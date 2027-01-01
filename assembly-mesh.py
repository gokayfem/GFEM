#!/usr/bin/env python3
"""Convert a local millimetre STEP assembly into a bonded Elements mesh."""
import argparse
import json
import math
from pathlib import Path
import re
import tempfile


def check_step(path):
    if path.suffix.lower() not in (".stp", ".step") or path.stat().st_size > 32 << 20:
        raise ValueError("Expected a .step or .stp file up to 32 MiB")
    text = re.sub(r"/\*.*?\*/|'(?:''|[^'])*'", "", path.read_bytes().decode("latin1"), flags=re.S)
    text = re.sub(r"\s+", "", text.upper())
    if not text.startswith("ISO-10303-21;HEADER;") or not text.endswith("END-ISO-10303-21;"):
        raise ValueError("Expected a complete STEP Part 21 file")
    units = set()
    contexts = 0
    for record in text.split(";"):
        if "LENGTH_UNIT(" in record:
            if not re.fullmatch(r"#\d+=\(LENGTH_UNIT\(\)NAMED_UNIT\(\*\)SI_UNIT\(\.MILLI\.,\.METRE\.\)\)", record):
                raise ValueError("Re-export in millimetres with explicit SI length units")
            units.add(record.split("=")[0])
        if "EXTERNALLY_DEFINED_REPRESENTATION(" in record or "DOCUMENT_FILE(" in record:
            raise ValueError("Use a standalone assembly with embedded solids")
    for record in text.split(";"):
        if "GEOMETRIC_REPRESENTATION_CONTEXT(3)" in record:
            contexts += 1
            matches = re.findall(r"GLOBAL_UNIT_ASSIGNED_CONTEXT\(\(([^()]*)\)\)", record)
            if len(matches) != 1 or len(units.intersection(matches[0].split(","))) != 1:
                raise ValueError("Missing or ambiguous millimetre units in 3D context")
    if not contexts:
        raise ValueError("No 3D STEP context with explicit millimetre units")


def solids(model):
    model.occ.synchronize()
    bodies = sorted(model.getEntities(3))
    if not 1 <= len(bodies) <= 128 or not 1 <= len(model.getEntities(2)) <= 10000 - len(bodies):
        raise ValueError("Require 1 to 128 closed solids and at most 10000 body + surface entities")
    for dim in (2, 1, 0):
        for _, tag in model.getEntities(dim):
            if not len(model.getAdjacencies(dim, tag)[0]):
                raise ValueError("Detached geometry. Export solids only")
    return bodies


def describe(model, entity):
    mass = model.occ.getMass(*entity)
    if not math.isfinite(mass) or mass <= 0:
        raise ValueError("Invalid CAD volume or area")
    return dict(tag=entity[1], measure=mass, centroid=list(model.occ.getCenterOfMass(*entity)))


def geometry(g, args):
    model = g.model
    occ = model.occ
    g.option.setString("Geometry.OCCTargetUnit", "MM")
    occ.importShapes(str(args.source.resolve()), highestDimOnly=False, format="step")
    if args.heal:
        occ.healShapes(tolerance=args.heal, fixDegenerated=True, fixSmallEdges=True,
                       fixSmallFaces=True, sewFaces=True, makeSolids=True)
    inputs = solids(model)
    data = dict(source=args.source.name, gmsh=g.__version__, units="mm", heal=args.heal,
                size=args.size, order=args.order, local=args.local, bodies={}, surfaces={})
    for dim, tag in inputs:
        data["bodies"][f"Body_{tag}"] = dict(describe(model, (dim, tag)), label=model.getEntityName(dim, tag))
    if len(inputs) > 1:
        _, mapping = occ.fragment(inputs[:1], inputs[1:])
        if len(mapping) != len(inputs):
            raise ValueError("Incomplete body correspondence")
    else:
        mapping = [inputs]
    outputs = solids(model)
    owners = {}
    groups = {}
    for (_, tag), mapped in zip(inputs, mapping):
        name = f"Body_{tag}"
        volumes = [v for d, v in mapped if d == 3]
        if not volumes:
            raise ValueError("Body disappeared during fragmentation")
        for v in volumes:
            if v in owners:
                raise ValueError("Overlapping solids. Remove intersecting volume before meshing")
            owners[v] = name
        body = data["bodies"][name]
        if not math.isclose(sum(occ.getMass(3, v) for v in volumes), body["measure"], rel_tol=1e-6):
            raise ValueError("Body volume changed during fragmentation")
        body["volumes"] = volumes
        groups[name] = [(3, v) for v in volumes]
        model.addPhysicalGroup(3, volumes, name=name)
    if set(owners) != {v for _, v in outputs}:
        raise ValueError("Unmapped fragment")
    for dim, tag in model.getEntities(2):
        up = [int(i) for i in model.getAdjacencies(dim, tag)[0]]
        if len(up) not in (1, 2):
            raise ValueError("Nonmanifold CAD face")
        name = f"Face_{tag}"
        data["surfaces"][name] = dict(describe(model, (dim, tag)), bodies=[owners[v] for v in up])
        groups[name] = [(dim, tag)]
        if len(up) == 1:
            model.addPhysicalGroup(dim, [tag], name=name)
    # All incident volumes at an edge or vertex must be connected locally
    # through faces. Otherwise shared nodes would create an unintended hinge.
    at_edge = {tag: set(map(int, model.getAdjacencies(1, tag)[0])) for _, tag in model.getEntities(1)}
    def check_link(faces):
        bodies = [set(data["surfaces"][f"Face_{f}"]["bodies"]) for f in faces]
        if not bodies:
            return
        seen = bodies[0].copy()
        while True:
            prev = len(seen)
            for adjacent in bodies:
                if adjacent & seen:
                    seen.update(adjacent)
            if len(seen) == prev:
                break
        if any(b - seen for b in bodies):
            raise ValueError("Point or edge joint. Use face contact or separate solids")
    for faces in at_edge.values():
        check_link(faces)
    for _, tag in model.getEntities(0):
        check_link(set().union(*(at_edge[int(edge)] for edge in model.getAdjacencies(0, tag)[0])))
    for _, tag in model.getEntities(1):
        groups[f"Edge_{tag}"] = [(1, tag)]
    data["edges"] = [i for _, i in model.getEntities(1)]
    return data, groups


def controls(model, groups, args):
    sizes = {}
    for option in args.local:
        name, sep, raw = option.partition("=")
        if not sep or name not in groups:
            raise ValueError(f"Unknown local target {name}. Use --inspect to list entities")
        h = float(raw)
        if not math.isfinite(h) or not 0 < h <= args.size:
            raise ValueError("Local size must be positive and at most --size")
        pending = groups[name].copy()
        while pending:
            entity = pending.pop()
            if sizes.get(entity, math.inf) <= h:
                continue
            sizes[entity] = h
            if entity[0]:
                pending.extend(model.getBoundary([entity], combined=False, oriented=False))
    # Conservative coarse checks before invoking the native mesher.
    for d, limit in ((3, 3000), (2, 14000), (1, 18000)):
        total = sum(model.occ.getMass(*e) / sizes.get(e, args.size) ** d for e in model.getEntities(d))
        if not math.isfinite(total) or total > limit:
            raise ValueError("Mesh size too small for Elements. Increase --size or local targets")
    if sizes:
        def target(dim, tag, x, y, z, lc):
            return min(lc, sizes.get((dim, tag), args.size))
        model.mesh.setSizeCallback(target)


def convert(g, args):
    model = g.model
    mesh = model.mesh
    report, groups = geometry(g, args)
    if args.inspect:
        print(json.dumps(report, indent=2, allow_nan=False))
        return
    controls(model, groups, args)
    for option, value in {"MeshSizeMax": args.size, "MeshSizeFromCurvature": 12,
                          "MeshSizeExtendFromBoundary": 0, "MshFileVersion": 4.1,
                          "Binary": 0, "SaveAll": 0}.items():
        g.option.setNumber("Mesh." + option, value)
    mesh.generate(3)
    if args.order == 2:
        mesh.setOrder(2)
    types, blocks, _ = mesh.getElements(3)
    if list(types) != [4 if args.order == 1 else 11]:
        raise ValueError("Unexpected solid element types")
    tags = blocks[0]
    nodes = len(mesh.getNodes()[0])
    triangles = sum(map(len, mesh.getElements(2)[1]))
    if not 1 <= len(tags) <= 10000 or nodes > 12000 or triangles + len(tags) > 100000:
        raise ValueError("Mesh exceeds Elements limits. Increase size")
    for _, v in model.getEntities(3):
        if not sum(map(len, mesh.getElements(3, v)[1])):
            raise ValueError("Unmeshed CAD volume")
    det = mesh.getElementQualities(tags, "minDetJac")
    if len(det) != len(tags) or not all(math.isfinite(x) and x > 0 for x in det):
        raise ValueError("Nonpositive or invalid Jacobian. Refine or repair geometry")
    report.update(nodes=nodes, tetrahedra=len(tags), minDetJac=float(min(det)))
    with tempfile.TemporaryDirectory(dir=args.output.parent) as folder:
        tmp = Path(folder) / "mesh.msh"
        g.write(str(tmp))
        with tmp.open("a", encoding="ascii") as f:
            f.write("\n$Comments\n" + json.dumps(report, allow_nan=False) + "\n$EndComments\n")
        if tmp.stat().st_size > 8 << 20:
            raise ValueError("Mesh exceeds 8 MiB. Increase size")
        tmp.replace(args.output)
    print(f"{len(report['bodies'])} bodies, {nodes} nodes, {len(tags)} Tet{4 if args.order == 1 else 10}, "
          f"min det J {min(det):.6g}. Body and face provenance in MSH $Comments.")


def main():
    p = argparse.ArgumentParser(description="Bond millimetre STEP solids by conformal fragmentation and export Elements MSH 4.1.")
    p.add_argument("source", type=Path)
    p.add_argument("output", type=Path, nargs="?")
    p.add_argument("--inspect", action="store_true", help="print post-fragment entity map as JSON without meshing")
    p.add_argument("--size", type=float, help="maximum target size in mm")
    p.add_argument("--heal", type=float, metavar="MM", help="heal and sew before body indexing using this tolerance")
    p.add_argument("--local", action="append", default=[], metavar="NAME=MM", help="repeat for Body_N, Face_N or Edge_N")
    p.add_argument("--order", type=int, choices=(1, 2), default=1)
    p.add_argument("--force", action="store_true", help="replace existing .msh on success")
    args = p.parse_args()
    if args.inspect:
        if args.output or args.local or args.size is not None:
            p.error("--inspect requires only the input STEP and optional --heal")
    else:
        if args.size is None or not math.isfinite(args.size) or not 1e-9 <= args.size <= 1e9:
            p.error("--size must be between 1e-9 and 1e9 mm")
        if not args.output or args.output.suffix.lower() != ".msh" or (args.output.exists() and not args.force):
            p.error("Choose a new .msh path or use --force")
    if args.heal is not None and not (0 < args.heal <= 1 and (args.inspect or args.heal < args.size)):
        p.error("Healing tolerance must be positive, at most 1 mm and less than --size")
    try:
        check_step(args.source)
        import gmsh
        gmsh.initialize([], readConfigFiles=False)
        try:
            gmsh.option.setNumber("General.Verbosity", 0 if args.inspect else 2)
            convert(gmsh, args)
        finally:
            gmsh.finalize()
    except ImportError as error:
        p.error(f"Install gmsh separately with python -m pip install gmsh ({error})")
    except Exception as error:
        p.error(str(error))


if __name__ == "__main__":
    main()

