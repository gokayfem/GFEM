"""Generate lug.json using the Gmsh Python module with OpenCASCADE.

The bundled mesh was built with Gmsh 5.0.0. Gmsh is only required to
regenerate the mesh. All dimensions are in millimetres.
"""
import argparse
import json
import sys
from pathlib import Path

import gmsh


def build(size, crown=None):
    model = gmsh.model
    model.add("Lifting lug")
    cad = model.occ
    mesh = model.mesh
    point = lambda x, z: cad.addPoint(x, -9, z)
    line, arc = cad.addLine, cad.addCircleArc
    # Two R15 concave fillets tangent to the foot and a 54 mm wide eye
    # topped by an R27 crown. Extrude the perforated profile along Y.
    center = point(0, 51)
    a, b, c, d, e, f, g = [point(x, z) for x, z in
                             [(-42, 12), (42, 12), (27, 27), (27, 51),
                              (0, 78), (-27, 51), (-27, 27)]]
    rim = cad.addCurveLoop([line(a, b), arc(b, point(42, 27), c), line(c, d),
                            arc(d, center, e), arc(e, center, f), line(f, g),
                            arc(g, point(-42, 27), a)])
    circle = [point(12, 51), point(0, 39), point(-12, 51), point(0, 63)]
    hole = cad.addCurveLoop([arc(circle[i-1], center, circle[i]) for i in range(4)])
    profile = cad.addPlaneSurface([rim, hole])
    lug = cad.extrude([(2, profile)], 0, 18, 0)[1]
    foot = cad.addBox(-52, -25, 0, 104, 50, 12)
    bodies, _ = cad.fragment([lug], [(3, foot)])
    cad.synchronize()
    for option, value in {
        "General.NumThreads": 1, "Mesh.MeshSizeMax": size,
        "Mesh.MeshSizeMin": crown or size, "Mesh.Algorithm3D": 1,
        "Mesh.HighOrderOptimize": 2, "Mesh.ElementOrder": 2,
    }.items():
        gmsh.option.setNumber(option, value)
    if crown is not None:
        # Refine about the full pin contact line x=0,z=63. Limit extension
        # of the fine bore size into the bulk and keep the base coarse.
        gmsh.option.setNumber("Mesh.MeshSizeExtendFromBoundary", 0)
        field = mesh.field.add("MathEval")
        mesh.field.setString(field, "F",
            f"{crown} + 0.75*Max(0,Sqrt(x*x+(z-63)^2)-3)")
        mesh.field.setAsBackgroundMesh(field)
    mesh.generate(3)
    tags, tet = mesh.getElementsByType(11)
    det = min(mesh.getElementQualities(tags, "minDetJac"))
    if det <= 0:
        raise ValueError("Nonpositive minimum Jacobian")
    ids, coords, _ = mesh.getNodes()
    points = {int(i): [round(float(v), 10) for v in coords[3*j:3*j+3]]
              for j, i in enumerate(ids)}
    used = sorted(set(map(int, tet)))
    index = {tag: i for i, tag in enumerate(used)}
    nodes = [points[i] for i in used]

    def rows(conn, count):
        return [[index[int(v)] for v in conn[i:i+count]] for i in range(0, len(conn), count)]

    cells = [{"type": "Tet10", "nodes": h, "material": "Steel"} for h in rows(tet, 10)]
    groups = {}
    for dim, face in model.getBoundary(bodies, combined=True, oriented=False):
        assert dim == 2
        _, facets = mesh.getElementsByType(9, face)
        q = rows(facets, 6)
        x = [nodes[j] for facet in q for j in facet]
        if all(abs(v[2]) < 1e-6 for v in x):
            group = "Base underside"
        elif all(abs(v[0]**2 + (v[2]-51)**2 - 12**2) < 1e-5 for v in x):
            group = "Upper bore" if min(v[2] for v in x) >= 51-1e-6 else "Lower bore"
        else:
            group = "Free exterior"
        groups.setdefault(group, []).extend(q)
    assert len(groups) == 4 and cells
    print(len(nodes), "nodes,", len(cells), "tetrahedra. Minimum det J", det, file=sys.stderr)
    return {
        "name": "Lifting lug",
        "notes": "Monolithic elastic steel lug. The underside is fixed. Inward pressure on "
                 "the upper bore tapers from 50 MPa at the crown to zero at mid-height. "
                 "The pin and its contact are omitted. Local peak stresses are mesh dependent.",
        "materials": {"Steel": {"E": 210000, "nu": 0.3}},
        "nodes": nodes, "elements": cells, "groups": groups,
        "supports": [{"group": "Base underside", "values": [0, 0, 0]}],
        "loads": [{"kind": "pressure", "group": "Upper bore", "value": 50,
                   "linear": [-51/12, 0, 0, 1/12]}],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", action="store_true",
                        help="generate graded meshes for local-study.cjs")
    args = parser.parse_args()
    gmsh.initialize()
    try:
        gmsh.option.setNumber("General.Terminal", 0)
        targets = [(h, 16) for h in (6, 4, 3, 2.5, 2)] + [(2, 10), (2, 8)]
        for h, bulk in targets if args.local else [(None, 37)]:
            gmsh.clear()
            data = build(bulk, h)
            suffix = "" if bulk == 16 else f"-bulk-{bulk}"
            name = f"lug-local-{h}{suffix}.json" if args.local else "lug.json"
            Path(__file__).with_name(name).write_text(
                json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n")
    finally:
        gmsh.finalize()
