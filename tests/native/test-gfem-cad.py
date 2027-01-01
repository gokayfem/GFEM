"""Local integration tests for Tk launcher CLI using temporary CAD fixtures."""
import json
import math
from pathlib import Path
import re
import subprocess
import sys
import tempfile

import gmsh

ROOT = Path(__file__).resolve().parents[2]


def run(*args, error=None):
    p = subprocess.run([sys.executable, "tools/cad/gfem-cad.py", *args], cwd=ROOT, text=True, capture_output=True)
    if error:
        assert p.returncode and error in p.stderr, (args, p.stdout, p.stderr)
        return
    assert not p.returncode, (args, p.stderr)
    return json.loads(p.stdout)


with tempfile.TemporaryDirectory() as folder:
    tmp = Path(folder)
    source = tmp / "bonded pair.step"
    gmsh.initialize([], readConfigFiles=False)
    try:
        gmsh.option.setNumber("General.Verbosity", 0)
        for x in (0, 10):
            gmsh.model.occ.addBox(x, 0, 0, 10, 10, 10)
        gmsh.model.occ.synchronize()
        gmsh.write(str(source))
    finally:
        gmsh.finalize()
    raw = source.read_bytes()
    for units, prefix, factor, element in [("mm", b".MILLI.", 1, "Tet10"), ("cm", b".CENTI.", 10, "Tet4"),
                                           ("m", b"$", 1000, "Tet4")]:
        modified = re.sub(rb"SI_UNIT\(\.MILLI\.,\.METRE\.\)", b"SI_UNIT("+prefix+b",.METRE.)", raw)
        source.write_bytes(modified)
        args = ["--units", units]
        inspection = run(source, "--inspect", *args)
        bodies = inspection["bodies"]
        assert len(bodies) == 2 and inspection["sourceUnits"] == units
        assert all(math.isclose(b["measure"], (10*factor)**3, rel_tol=1e-7) for b in bodies.values())
        out = tmp / ("project "+units+".json")
        options = [*args, "--element", element, "--size", "4", "--title", "Bracket demo",
                   "--local", next(iter(bodies))+"=3", "--heal", "1e-8"]
        report = run(source, out, *options)
        assert report["bodies"] == 2 and report["groups"] == 10 and report["type"] == element
        assert math.isclose(report["bounds"][1][0], 20*factor, rel_tol=1e-8)
        doc = json.loads(out.read_text(encoding="utf-8"))
        assert doc["format"] == "gfem-project" and doc["name"] == "Bracket demo"
        assert doc["studies"][0]["kind"] == "structural"
        m = doc["parts"][0]["model"]
        assert set(m["materials"]) == set(bodies)
        assert set(m["groups"]) == {n for n, v in inspection["surfaces"].items() if len(v["bodies"]) == 1}
        assert m["loads"] == m["supports"] == []
        assert all(e["type"] == element for e in m["elements"])
        before = out.read_bytes()
        run(source, out, *options, error="unused")
        assert out.read_bytes() == before and source.read_bytes() == modified
    target = tmp / "failed.json"
    run(source, target, "--size", "4", "--units", "mm", error="length units")
    run(source, target, "--size", "0", error="--size")
    run(source, target, "--size", "4", "--units", "m", "--local", "Face_9001=2", error="Unknown local")
    source.write_bytes(b"invalid")
    run(source, target, "--size", "4", error="STEP Part 21")
    assert not target.exists()
    assert len(list(tmp.iterdir())) == 4
    print("Desktop importer CLI passed SI lengths, previews, validation and no-overwrite checks")

# Optional Tk test on a desktop with Tk installed. No window or dialogs are shown.
if "--tk" in sys.argv:
    import runpy
    import time
    import tkinter as tk
    from tkinter import filedialog, ttk
    from unittest.mock import patch

    def descendants(root):
        for w in root.winfo_children():
            yield w
            yield from descendants(w)

    with tempfile.TemporaryDirectory() as folder:
        src = Path(folder) / "test.step"
        src.write_bytes(raw)
        dest = Path(folder) / "tk.json"
        root = tk.Tk()
        root.withdraw()

        def smoke():
            controls = list(descendants(root))
            buttons = {w.cget("text"): w for w in controls if isinstance(w, ttk.Button)}
            area = next(w for w in controls if isinstance(w, tk.Text))
            canvas = next(w for w in controls if isinstance(w, tk.Canvas))
            buttons["Browse…"].invoke()
            for label in ("Inspect CAD", "Preview mesh"):
                button = buttons[label]
                button.invoke()
                until = time.monotonic() + 45
                while button.instate(["disabled"]) and time.monotonic() < until:
                    root.update()
                    time.sleep(.03)
                assert not button.instate(["disabled"]), "Preview did not finish"
                assert "Body_1" in area.get("1.0", "end")
            assert len(canvas.find_all()) > 10
            buttons["Save project…"].invoke()
            doc = json.loads(dest.read_text(encoding="utf-8"))
            assert len(doc["parts"][0]["model"]["materials"]) == 2
            buttons["Browse…"].invoke()
            assert buttons["Save project…"].instate(["disabled"])
            root.destroy()

        with patch.object(tk, "Tk", return_value=root), patch.object(root, "mainloop", smoke), \
                patch.object(filedialog, "askopenfilename", return_value=str(src)), \
                patch.object(filedialog, "asksaveasfilename", return_value=str(dest)):
            runpy.run_path(str(ROOT / "tools/cad/gfem-cad.py"))["desktop"]()
        print("Tk inspector, preview, save and edit invalidation passed")
