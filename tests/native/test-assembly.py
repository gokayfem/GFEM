"""Integration checks with local Python gmsh and Node, isolated temporary STEP inputs."""
from pathlib import Path
import json
import subprocess
import sys
import tempfile
import gmsh

ROOT = Path(__file__).resolve().parents[2]


def cad(path, x, y=0):
    gmsh.initialize([], readConfigFiles=False)
    try:
        gmsh.option.setNumber("General.Verbosity", 0)
        for origin in (0, x):
            gmsh.model.occ.addBox(origin, y if origin else 0, 0, 10, 10, 10)
        gmsh.model.occ.synchronize()
        gmsh.write(str(path))
    finally:
        gmsh.finalize()


def run(*args, error=None):
    p = subprocess.run([sys.executable, "tools/cad/assembly-mesh.py", *args], cwd=ROOT, capture_output=True, text=True)
    if error:
        assert p.returncode and error in p.stderr, (args, p.stdout, p.stderr)
    else:
        assert p.returncode == 0, (args, p.stdout, p.stderr)
    return p.stdout


def verify(path, order, joined):
    text = path.read_text(encoding="ascii")
    meta = json.loads(text.split("$Comments")[1].split("$EndComments")[0])
    assert meta["order"] == order and len(meta["bodies"]) == 2
    assert sum(len(f["bodies"]) == 2 for f in meta["surfaces"].values()) == int(joined)
    script = """
const assert=require('node:assert/strict'),fs=require('node:fs')
const m=require('./src/io/msh').readElements(fs.readFileSync(process.argv[1],'utf8'))
const top=require('./src/mechanics/elements').topology(m)
const [a,b]=Object.keys(m.materials)
assert.equal(Object.keys(m.materials).length,2)
assert.equal(Object.keys(m.groups).length,process.argv[3]==='True'?10:12)
assert.equal(top.bounds.size,Object.values(m.groups).flat().length)
assert(m.elements.every(e=>e.type===process.argv[2]))
const nodes=id=>new Set(m.elements.filter(e=>e.material===id).flatMap(e=>e.nodes))
const right=nodes(b)
const shared=[...nodes(a)].filter(i=>right.has(i))
assert.equal(shared.length>0,process.argv[3]==='True')
assert(shared.every(i=>Math.abs(m.nodes[i][0]-10)<1e-8))
"""
    subprocess.run(["node", "-e", script, path, "Tet4" if order == 1 else "Tet10", str(joined)], cwd=ROOT, check=True)
    return meta


with tempfile.TemporaryDirectory() as root:
    source = Path(root) / "pair.step"
    out = source.with_suffix(".msh")
    cad(source, 10)
    info = json.loads(run(source, "--inspect"))
    assert len(info["bodies"]) == 2
    base = (source, out, "--size", "4")
    run(*base)
    original = verify(out, 1, True)
    run(*base, error="--force")
    old = out.read_bytes()
    run(*base, "--force", "--local", "Face_9999=2", error="Unknown local")
    run(*base, "--force", "--size", "0.0001", error="size too small")
    assert old == out.read_bytes()
    face = next(k for k, v in info["surfaces"].items() if len(v["bodies"]) == 2)
    run(*base, "--force", "--local", next(iter(info["bodies"]))+"=2", "--local", face+"=1.8",
        "--local", "Edge_"+str(info["edges"][0])+"=1.7")
    assert verify(out, 1, True)["nodes"] > original["nodes"]
    run(*base, "--force", "--order", "2")
    verify(out, 2, True)
    run(*base, "--force", "--heal", "1e-7")
    verify(out, 1, True)
    cad(source, 15)
    run(*base, "--force")
    verify(out, 1, False)
    cad(source, 10, 10)
    run(*base, '--force', error='Point or edge joint')
    cad(source, 8)
    run(*base, "--force", error="Overlapping solids")
    source.write_bytes(source.read_bytes().replace(b".MILLI.", b".CENTI."))
    run(*base, "--force", error="millimetres")
    print("Assembly mesh checks passed")

