#!/usr/bin/env python3
"""Optional local STEP mesher. Install the Python gmsh package separately."""
import argparse
import math
from pathlib import Path
import re
import tempfile


def check_step(path):
    if path.suffix.lower() not in (".stp", ".step") or path.stat().st_size > 32 << 20:
        raise ValueError("Expected a .step or .stp file up to 32 MiB")
    # Ignore comments and quoted names when inspecting Part 21 declarations.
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
        if "NEXT_ASSEMBLY_USAGE_OCCURRENCE(" in record:
            raise ValueError("Export one solid without assembly instances")
    for record in text.split(";"):
        if "GEOMETRIC_REPRESENTATION_CONTEXT(3)" in record:
            contexts += 1
            matches = re.findall(r"GLOBAL_UNIT_ASSIGNED_CONTEXT\(\(([^()]*)\)\)", record)
            if len(matches) != 1 or len(units.intersection(matches[0].split(","))) != 1:
                raise ValueError("Missing or ambiguous millimetre units in 3D context")
    if not contexts:
        raise ValueError("No 3D STEP context with explicit millimetre units")


def convert(g, args):
    model = g.model
    mesh = model.mesh
    g.option.setString("Geometry.OCCTargetUnit", "MM")
    model.occ.importShapes(str(args.source), highestDimOnly=False, format="step")
    model.occ.synchronize()
    bodies = model.getEntities(3)
    faces = model.getEntities(2)
    if len(bodies) != 1 or not 1 <= len(faces) <= 9999:
        raise ValueError("Expected one closed solid with 1 to 9999 faces")
    for dim in (2, 1, 0):
        for _, tag in model.getEntities(dim):
            if not len(model.getAdjacencies(dim, tag)[0]):
                raise ValueError("Detached geometry found. Export a single solid alone")
    volume = model.occ.getMass(*bodies[0])
    if not math.isfinite(volume) or volume <= 0:
        raise ValueError("Invalid CAD volume")
    if volume ** (1/3) / args.size > 17:
        raise ValueError("Size too small for the 10000 tetrahedron limit. Increase --size")
    model.addPhysicalGroup(3, [bodies[0][1]], name="Solid")
    for dim, tag in faces:
        model.addPhysicalGroup(dim, [tag], name=f"Face_{tag}")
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
        raise ValueError("Mesh exceeds Elements limits. Increase --size")
    det = mesh.getElementQualities(tags, "minDetJac")
    if len(det) != len(tags) or not all(math.isfinite(x) and x > 0 for x in det):
        raise ValueError("Nonpositive or invalid Jacobian. Refine or repair the geometry")
    with tempfile.TemporaryDirectory(dir=args.output.parent) as folder:
        tmp = Path(folder) / "mesh.msh"
        g.write(str(tmp))
        if tmp.stat().st_size > 8 << 20:
            raise ValueError("Mesh exceeds 8 MiB. Increase --size")
        tmp.replace(args.output)
    print(f"{nodes} nodes, {len(tags)} Tet{4 if args.order == 1 else 10}, "
          f"{len(faces)} faces, CAD volume {volume:.8g} mm^3, min det J {min(det):.6g}")
    for dim, tag in faces:
        center = model.occ.getCenterOfMass(dim, tag)
        print(f"Face_{tag} {model.getType(dim, tag)} centroid (mm)", *(f"{x:.7g}" for x in center))


def main():
    p = argparse.ArgumentParser(description="Convert one millimetre STEP solid to ASCII MSH 4.1 using Python gmsh (OpenCASCADE).",
        epilog="Explicit SI mm only. No assemblies or loose surfaces. Limits: 32 MiB STEP, 8 MiB MSH, 10000 tets, 12000 nodes. "
        "Complex geometry can exhaust memory before final checks. Inspect Face_* groups after each import. Check mesh convergence separately.")
    p.add_argument("source", type=Path)
    p.add_argument("output", type=Path, help="destination .msh")
    p.add_argument("--size", type=float, required=True, help="maximum target mesh size in mm")
    p.add_argument("--order", type=int, choices=(1, 2), default=1, help="1 for Tet4 (default), 2 for curved Tet10")
    p.add_argument("--force", action="store_true", help="replace existing .msh on success")
    args = p.parse_args()
    if not math.isfinite(args.size) or args.size <= 0:
        p.error("--size must be finite and positive")
    if args.output.suffix.lower() != ".msh" or (args.output.exists() and not args.force):
        p.error("Choose a new .msh path or use --force")
    try:
        check_step(args.source)
        import gmsh
        gmsh.initialize([], readConfigFiles=False)
        try:
            gmsh.option.setNumber("General.Verbosity", 2)
            convert(gmsh, args)
        finally:
            gmsh.finalize()
    except ImportError as error:
        p.error(f"Install gmsh separately with python -m pip install gmsh ({error})")
    except Exception as error:
        p.error(str(error))


if __name__ == "__main__":
    main()
