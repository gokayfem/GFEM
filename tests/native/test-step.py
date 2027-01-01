"""Optional STEP round trip. Requires Python gmsh, Node and the built gfem.wasm."""
from pathlib import Path
import subprocess
import sys
import tempfile
import gmsh

ROOT = Path(__file__).resolve().parents[2]
SOLVE = """
const assert = require('node:assert/strict')
const m = require('./src/io/msh').readElements(require('node:fs').readFileSync(process.argv[1],'utf8'))
assert.deepEqual(Object.keys(m.materials), ['Solid'])
assert.equal(Object.keys(m.groups).length,7)
assert(m.elements.every(e => e.type === process.argv[2]))
function end(x) {
  const names = Object.keys(m.groups).filter(k => m.groups[k].flat().every(i => Math.abs(m.nodes[i][0]-x)<1e-7))
  assert.equal(names.length,1)
  return names[0]
}
m.supports.push({group:end(0),values:[0,0,0]})
m.loads.push({group:end(20),kind:'force',vector:[100,0,0]})
const s = require('./src/mechanics/elements').solve(m)
assert(s.energy>0 && s.residual<1e-5)
assert(Math.abs(s.R.reduce((a,v)=>a+v[0],0)+100)<1e-5)
console.log(process.argv[2], m.elements.length, 'elements, residual', s.residual)
"""


def test(folder):
    plate = folder / "plate.step"
    pair = folder / "pair.step"
    gmsh.initialize([], readConfigFiles=False)
    try:
        gmsh.option.setNumber("General.Terminal", 0)
        occ = gmsh.model.occ
        occ.cut([(3, occ.addBox(0, 0, 0, 20, 12, 3))],
                [(3, occ.addCylinder(10, 6, -1, 0, 0, 5, 2))])
        occ.synchronize()
        gmsh.write(str(plate))
        occ.addBox(30, 0, 0, 10, 10, 10)
        occ.synchronize()
        gmsh.write(str(pair))
    finally:
        gmsh.finalize()
    cmd = [sys.executable, ROOT / "tools/cad/step-mesh.py", "--size", "4"]
    for order, kind in enumerate(["Tet4", "Tet10"], 1):
        msh = folder / (kind + ".msh")
        subprocess.run([*cmd, plate, msh, "--order", str(order)], check=True)
        subprocess.run(["node", "-e", SOLVE, msh, kind], cwd=ROOT, check=True)
    ambiguous = folder / "ambiguous.stp"
    ambiguous.write_bytes(plate.read_bytes().replace(b".MILLI.", b"$"))
    dest = folder / "invalid.msh"
    for bad, reason in [(ambiguous, "millimetre"), (pair, "solid")]:
        run = subprocess.run([*cmd, bad, dest], capture_output=True, text=True)
        assert run.returncode and reason in run.stderr and not dest.exists(), run.stderr


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        test(Path(directory))
