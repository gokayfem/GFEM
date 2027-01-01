#!/usr/bin/env python3
"""Recognize one analytic STEP plate and save an editable GFEM bore recipe."""
import argparse
from collections import Counter
import json
import math
from pathlib import Path
import runpy
import subprocess
import tempfile
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent


def require(ok, detail):
    if not ok:
        raise ValueError("Expected a rectangular XY plate with one centered Z through bore. " + detail)


def recognize(model, assembly, recenter):
    occ = model.occ
    bodies = assembly.solids(model)
    require(len(bodies) == 1, "Export one solid.")
    faces = model.getEntities(2)
    require(Counter(model.getType(*f) for f in faces) == {"Plane": 6, "Cylinder": 1},
            "Expected six planes and one unsplit cylinder.")
    edges = model.getEntities(1)
    circles = [e for e in edges if model.getType(*e) == "Circle"]
    require(len(circles) == 2 and sum(model.getType(*e) == "Line" for e in edges) == len(edges)-2,
            "Expected two full circles and straight edges.")
    # Vertex coordinates avoid the tolerance padding on OCC bounding boxes.
    vertices = [model.getValue(*v, []) for v in model.getEntities(0)]
    require(len(vertices) >= 8 and all(math.isfinite(x) for p in vertices for x in p), "Invalid vertices.")
    lo = [float(min(axis)) for axis in zip(*vertices)]
    hi = [float(max(axis)) for axis in zip(*vertices)]
    w, h, t = [b-a for a, b in zip(lo, hi)]
    x, y, z = lo[0]+w/2, lo[1]+h/2, lo[2]
    r = occ.getMass(*circles[0])/math.tau
    tol = 1e-7
    require(min(t, r, w/2-r, h/2-r) > tol, "Degenerate dimensions.")
    for edge, level in zip(sorted(circles, key=lambda e: occ.getCenterOfMass(*e)[2]), [z, hi[2]]):
        require(math.dist(occ.getCenterOfMass(*edge), (x, y, level)) <= tol and
                abs(occ.getMass(*edge)/math.tau-r) <= tol, "Bore rims do not match the plate center and ends.")
    area = w*h-math.pi*r*r
    expected = sorted([area, area, t*w, t*w, t*h, t*h, math.tau*r*t])
    measured = sorted(occ.getMass(*f) for f in faces)
    require(all(math.isclose(a, b, rel_tol=1e-9) for a, b in zip(expected, measured)), "Face area mismatch.")
    volume = occ.getMass(*bodies[0])
    require(math.isclose(volume, area*t, rel_tol=1e-9), "Volume mismatch.")

    # Compare in the original frame before discarding any placement information.
    block = occ.addBox(*lo, w, h, t)
    tool = occ.addCylinder(x, y, z-t, 0, 0, 3*t, r)
    reference, _ = occ.cut([(3, block)], [(3, tool)])
    require(len(reference) == 1 and reference[0][0] == 3, "Could not reconstruct plate.")
    ref_volume = occ.getMass(*reference[0])
    common, _ = occ.intersect(bodies, reference)
    require(len(common) == 1 and common[0][0] == 3, "Could not verify intersection.")
    shared = occ.getMass(*common[0])
    difference = abs(volume-shared)+abs(ref_volume-shared)
    require(difference <= 1e-9*min(volume, math.pi*r*r*t), "Reconstructed geometry differs from STEP.")
    if not recenter and max(abs(x), abs(y), abs(z)) > tol:
        raise ValueError(f"Plate base center is {(x, y, z)} mm. Use --recenter to move it to the origin.")
    return dict(width=w, height=h, thickness=t, radius=r), dict(
        sourceVolumeMm3=volume, differenceMm3=difference, translationMm=[-x, -y, -z])


def convert(args):
    if args.output.suffix.lower() != ".json" or args.output.exists():
        raise ValueError("Choose an unused .json filename")
    cad = SimpleNamespace(**runpy.run_path(str(HERE / "gfem-cad.py")))
    assembly = cad.read_assembly()
    with tempfile.TemporaryDirectory() as folder:
        temp = Path(folder)
        source = cad.snapshot(args.source, temp, "mm", assembly)
        import gmsh
        gmsh.initialize([], readConfigFiles=False)
        try:
            gmsh.option.setNumber("General.Verbosity", 0)
            gmsh.option.setString("Geometry.OCCTargetUnit", "MM")
            gmsh.model.occ.importShapes(str(source), highestDimOnly=False, format="step")
            dims, report = recognize(gmsh.model, assembly, args.recenter)
        finally:
            gmsh.finalize()
        geometry = dict(kind="bore", name=args.source.stem, **dims,
                        hoop=args.hoop, radial=args.radial, axial=args.axial)
        staged = temp / "project.json"
        child = subprocess.run(["node", str(HERE / "bore-project.cjs"), str(staged)],
                               input=json.dumps(dict(geometry=geometry, **report), allow_nan=False),
                               capture_output=True, text=True, encoding="utf-8")
        if child.returncode:
            raise ValueError(child.stderr.strip() or "Node project validation failed")
        report.update(json.loads(child.stdout))
        cad.publish(staged, args.output)
        return dict(geometry=geometry, **report)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--recenter", action="store_true", help="translate the bottom face center to (0,0,0)")
    parser.add_argument("--hoop", type=int, default=32)
    parser.add_argument("--radial", type=int, default=4)
    parser.add_argument("--axial", type=int, default=2)
    try:
        print(json.dumps(convert(parser.parse_args()), allow_nan=False))
    except Exception as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
