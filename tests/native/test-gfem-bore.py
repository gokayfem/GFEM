"""Exercise the offline STEP recognizer on actual OpenCASCADE exports."""
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile

import gmsh

ROOT = Path(__file__).resolve().parents[2]


def fixture(name, x=0, offset=0, depth=10, extra=False, angle=0):
    gmsh.clear()
    occ = gmsh.model.occ
    block = occ.addBox(x-35, -20, 0, 70, 40, 7)
    if depth:
        tool = occ.addCylinder(x+offset, 0, -1, 0, 0, depth, 8)
        occ.cut([(3, block)], [(3, tool)])
    if extra:
        occ.addBox(60, 0, 0, 1, 1, 1)
    if angle:
        occ.rotate(occ.getEntities(3), 0, 0, 0, 0, 0, 1, angle)
    occ.synchronize()
    gmsh.write(str(folder / (name+".step")))


def run(name, *options, error=None):
    proc = subprocess.run([sys.executable, str(ROOT / "tools/cad/gfem-bore.py"), str(folder / (name+".step")), str(output), *options],
                          text=True, capture_output=True)
    if error:
        assert proc.returncode and error in proc.stderr, (name, proc.stderr)
        if error != "unused":
            assert not output.exists()
    else:
        assert proc.returncode == 0, proc.stderr
        return json.loads(proc.stdout)


with tempfile.TemporaryDirectory() as tmp:
    folder = Path(tmp)
    output = folder / "result.json"
    gmsh.initialize([], readConfigFiles=False)
    try:
        gmsh.option.setNumber("General.Verbosity", 0)
        fixture("valid")
        fixture("translated", x=40)
        fixture("eccentric", offset=.001)
        fixture("blind", depth=5)
        fixture("plain", depth=0)
        fixture("assembly", extra=True)
        fixture("rotated", angle=.1)
    finally:
        gmsh.finalize()
    for name in ["eccentric", "blind", "plain", "assembly", "rotated"]:
        run(name, "--recenter", error="Expected a rectangular")
    run("translated", error="--recenter")
    run("valid", "--hoop", "9", error="hoop count")
    info = run("valid", "--hoop", "16", "--radial", "3", "--axial", "1")
    assert info["elements"] == 48 and info["nodes"] == 128
    assert math.isclose(info["sourceVolumeMm3"], (70*40-math.pi*64)*7)
    assert info["differenceMm3"] < 1e-6
    before = output.read_bytes()
    run("valid", error="unused")
    assert before == output.read_bytes()
    subprocess.run(["node", "-e", """
const assert=require('node:assert/strict'),P=require('./src/project/project'),R=require('./src/project/project-remesh')
const p=P.parse(require('node:fs').readFileSync(process.argv[1],'utf8'))
const {geometry:g,model:m}=p.parts[0]
assert.equal(g.kind,'bore')
assert.deepEqual([g.width,g.height,g.thickness],[70,40,7])
assert(Math.abs(g.radius-8)<1e-9)
assert.equal(m.groups.Bore.length,16)
assert(m.elements.every(e=>e.type==='Hex8'))
assert.deepEqual([m.loads,m.supports],[[],[]])
const edit=R.planGeometryEdit(p,p.studies[0].id,{...g,radius:9})
assert.equal(edit.project.parts[0].geometry.radius,9)
""", str(output)], cwd=ROOT, check=True)
    output.unlink()
    assert run("translated", "--recenter")["translationMm"] == [-40, 0, 0]
print("STEP bore recognition, rejection, placement, project editing and exclusive save passed")

