"""Generate a six-spoke static rotor in millimetres (tested with Gmsh 5.0.0).

Run python tools/cad/make-rotor.py to replace examples/rotor.gfem.json. The order
elevation may warn about distortion before the high-order optimization.
Reject any nonpositive minimum Jacobian after that optimization.
"""
import json
from math import cos, sin, radians, hypot
from pathlib import Path
import gmsh

def build():
    gmsh.model.add("Rotor")
    occ = gmsh.model.occ
    mesh = gmsh.model.mesh
    def cylinder(x,y,z,r,h):
        return (3,occ.addCylinder(x,y,z,0,0,h,r))
    disk = cylinder(0,0,0,76,10)
    boss = cylinder(0,0,10,22,12)
    body, _ = occ.fuse([disk],[boss])
    tools = [cylinder(0,0,-1,12,24)]
    # Swept spokes. Arcs preserve the inner and outer radii of each window.
    def polar(r,a):
        return r*cos(radians(a)),r*sin(radians(a))
    bolts = [polar(66,60*i) for i in range(6)]
    for index,bolt in enumerate(bolts):
        angle = index*60
        tools.append(cylinder(*bolt,-1,5,12))
        def point(r,a):
            return occ.addPoint(*polar(r,angle+a),-1)
        center = point(0,0)
        a,b,c,d = point(28,1), point(55,9), point(55,51), point(28,35)
        edges = [occ.addLine(a,b),occ.addCircleArc(b,center,c),
                 occ.addLine(c,d),occ.addCircleArc(d,center,a)]
        face = occ.addPlaneSurface([occ.addCurveLoop(edges)])
        tools.extend(pair for pair in occ.extrude([(2,face)],0,0,12) if pair[0]==3)
        occ.remove([(0,center)])
    solid, _ = occ.cut(body, tools)
    occ.synchronize()
    assert len(solid)==1
    for key,val in {"MeshSizeMax":13, "MeshSizeExtendFromBoundary":0,
                    "MinimumCirclePoints":7, "MaxNumThreads3D":1}.items():
        gmsh.option.setNumber("Mesh."+key,val)
    mesh.generate(3)
    mesh.setOrder(2)
    mesh.optimize('HighOrder')
    tags,ids = mesh.getElementsByType(11)
    det = mesh.getElementQualities(tags,"minDetJac")
    print(len(tags),"Tet10, min det J",min(det),"CAD volume",occ.getMass(*solid[0]))
    if min(det)<=0:
        raise ValueError("Invalid curved element")
    node_tags,xyz,_ = mesh.getNodes()
    lookup = {int(k):i for i,k in enumerate(node_tags)}
    # Rotate +90 degrees about X for a forward-facing hub.
    nodes = [[round(float(q),8) for q in (x,-z,y)] for x,y,z in xyz.reshape(-1,3)]
    def rows(values,n):
        return [[lookup[int(v)] for v in row] for row in values.reshape(-1,n)]
    elements = [dict(type="Tet10",nodes=row,material="Steel") for row in rows(ids,10)]
    groups = {"Hub bore":[],"Drive hole":[],"Other bolt holes":[],"Rim":[],"Web and hub":[]}
    for row in rows(mesh.getElementsByType(9)[1],6):
        def circle(x,z,r):
            return all(abs(hypot(nodes[i][0]-x,nodes[i][2]-z)-r)<1e-6 for i in row)
        name = "Web and hub"
        if circle(0,0,12):
            name = "Hub bore"
        elif circle(66,0,5):
            name = "Drive hole"
        elif any(circle(*bolt,5) for bolt in bolts[1:]):
            name = "Other bolt holes"
        elif circle(0,0,76):
            name = "Rim"
        groups[name].append(row)
    assert all(groups.values())
    return dict(name="Six-spoke rotor",type="Tet10",mode="solid",
                notes="Static steel rotor. The hub bore is fixed. A total force of 800 N tangentially (+Z) and 600 N axially (-Y) is spread over the +X bolt hole wall. No spin, fastener contact or preload. Sharp window corners and clamp edges need local refinement for stress assessment.",
                materials={"Steel":dict(E=210000,nu=0.3)},nodes=nodes,elements=elements,groups=groups,
                supports=[dict(group="Hub bore",values=[0,0,0])],
                loads=[dict(kind="force",group="Drive hole",vector=[0,-600,800])])

if __name__=="__main__":
    gmsh.initialize([], readConfigFiles=False)
    try:
        gmsh.option.setNumber("General.Verbosity",2)
        gmsh.option.setNumber("General.NumThreads",1)
        model = build()
        out = Path(__file__).resolve().parents[2]/"examples"/"rotor.gfem.json"
        out.write_text(json.dumps(model,separators=(",",":"))+"\n",encoding="utf-8")
        print(len(model["nodes"]),"nodes,",out.stat().st_size,"bytes")
    finally:
        gmsh.finalize()

