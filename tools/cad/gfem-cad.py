#!/usr/bin/env python3
"""Offline STEP project importer. Launch without arguments for the Tk interface."""
import argparse
from contextlib import redirect_stdout
import io
import runpy
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
SCALE = {"mm": 1, "cm": 10, "m": 1000}
PREFIX = {"mm": ".MILLI.", "cm": ".CENTI.", "m": "$"}


def read_assembly():
    return SimpleNamespace(**runpy.run_path(str(HERE / "assembly-mesh.py")))


def snapshot(source, folder, units, assembly):
    if source.suffix.lower() not in (".step", ".stp") or not source.is_file():
        raise ValueError("Select a standalone .step or .stp file")
    with source.open("rb") as f:
        raw = f.read((32 << 20) + 1)
    if len(raw) > 32 << 20:
        raise ValueError("STEP limit is 32 MiB")
    # Verify every declared length unit and every 3D context. The original
    # bytes go to OpenCASCADE, whose target unit is mm in assembly.geometry.
    text = re.sub(r"/\*.*?\*/|'(?:''|[^'])*'", "", raw.decode("latin1"), flags=re.S)
    text = re.sub(r"\s+", "", text.upper())
    if not text.startswith("ISO-10303-21;HEADER;") or not text.endswith("END-ISO-10303-21;"):
        raise ValueError("Expected a complete STEP Part 21 file")
    if any(token in text for token in ("EXTERNALLY_DEFINED_REPRESENTATION(", "DOCUMENT_FILE(",
                                       "EXTERNAL_SOURCE(", "REFERENCE;", "ANCHOR;")):
        raise ValueError("Select a standalone STEP with embedded geometry")
    found = set()
    for record in text.split(";"):
        if "LENGTH_UNIT(" in record:
            expected = "(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(" + PREFIX[units] + ",.METRE.))"
            tag, _, body = record.partition("=")
            if not re.fullmatch(r"#\d+", tag) or body != expected or tag in found:
                raise ValueError("STEP length units must consistently match " + units + " in explicit SI declarations")
            found.add(tag)
    contexts = [s for s in text.split(";") if "GEOMETRIC_REPRESENTATION_CONTEXT(3)" in s]
    if not contexts:
        raise ValueError("No explicit 3D STEP context")
    for record in contexts:
        items = re.findall(r"GLOBAL_UNIT_ASSIGNED_CONTEXT\(\(([^()]*)\)\)", record)
        if len(items) != 1 or len(found.intersection(items[0].split(","))) != 1:
            raise ValueError("Missing or ambiguous length unit in a 3D context")
    copy = folder / source.name
    copy.write_bytes(raw)
    if units == "mm":
        assembly.check_step(copy)
    return copy


def mm(value, units):
    result = float(value) * SCALE[units]
    if not math.isfinite(result) or not 1e-9 <= result <= 1e9:
        raise ValueError("Each length must be finite and between 1e-9 and 1e9 mm")
    return result


def publish(staged, output):
    if output.suffix.lower() != ".json" or output.exists():
        raise ValueError("Choose an unused .json filename")
    # Create the final link exclusively only after the complete file exists.
    with tempfile.TemporaryDirectory(dir=output.parent) as folder:
        tmp = Path(folder) / "project.json"
        shutil.copyfile(staged, tmp)
        try:
            os.link(tmp, output)
        except FileExistsError as error:
            raise ValueError("Destination exists. Choose a new project name") from error
        except OSError as error:
            raise ValueError(f"Choose a writable local folder with hard link support ({error})") from error


def convert(args):
    assembly = read_assembly()
    if not args.inspect and (not args.output or args.output.suffix.lower() != ".json" or args.output.exists()):
        raise ValueError("Choose an unused .json filename")
    if not args.inspect and not args.size:
        raise ValueError("Supply --size in the selected STEP length units")
    size = None if args.inspect else mm(args.size, args.units)
    heal = None if args.heal is None else mm(args.heal, args.units)
    if heal is not None and (heal > 1 or (size and heal >= size)):
        raise ValueError("Healing tolerance must be at most 1 mm and smaller than the target size")
    local = []
    for item in args.local:
        name, sep, value = item.partition("=")
        if not sep or not re.fullmatch(r"(Body|Face|Edge)_\d+", name):
            raise ValueError("Use Body_N=size, Face_N=size or Edge_N=size")
        local.append(f"{name}={mm(value, args.units)}")
    if not args.inspect and not shutil.which("node"):
        raise ValueError("Install Node.js and ensure the node command is on PATH")
    with tempfile.TemporaryDirectory() as folder:
        temp = Path(folder)
        source = snapshot(args.source, temp, args.units, assembly)
        msh = temp / "assembly.msh"
        job = SimpleNamespace(source=source, output=msh, size=size, order=1 if args.element == "Tet4" else 2,
                              heal=heal, local=local, inspect=args.inspect)
        import gmsh
        gmsh.initialize([], readConfigFiles=False)
        try:
            gmsh.option.setNumber("General.Verbosity", 0)
            if args.inspect:
                report, _ = assembly.geometry(gmsh, job)
                report["sourceUnits"] = args.units
                return report
            with redirect_stdout(io.StringIO()):
                assembly.convert(gmsh, job)
        finally:
            gmsh.finalize()
        staged = temp / "staged.json"
        cmd = ["node", str(HERE / "cad-project.cjs"), str(msh), str(staged),
               args.title or args.source.stem, args.units]
        child = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        if child.returncode:
            raise ValueError(child.stderr.strip() or "Node could not validate the project")
        result = json.loads(child.stdout)
        publish(staged, args.output)
        return result


def main():
    p = argparse.ArgumentParser(description="Offline STEP to GFEM Project. Run without arguments for the desktop importer.")
    p.add_argument("source", type=Path)
    p.add_argument("output", type=Path, nargs="?")
    p.add_argument("--inspect", action="store_true", help="list entity IDs, areas and volumes without meshing")
    p.add_argument("--units", choices=SCALE, default="mm", help="expected source and sizing units")
    p.add_argument("--element", choices=("Tet4", "Tet10"), default="Tet4")
    p.add_argument("--size", type=float, help="target size in selected units")
    p.add_argument("--heal", type=float, help="optional sewing tolerance in selected units")
    p.add_argument("--local", action="append", default=[], help="repeat Body_N=size, Face_N=size or Edge_N=size")
    p.add_argument("--title", help="project name, defaults to source stem")
    args = p.parse_args()
    if args.inspect and (args.output or args.local or args.size is not None):
        p.error("Inspection takes a STEP input, --units and optional --heal")
    try:
        result = convert(args)
        print(json.dumps(result, allow_nan=False))
    except ImportError as error:
        p.error(f"Install Python gmsh separately ({error})")
    except Exception as error:
        p.error(str(error))


def desktop():
    import tkinter as tk
    from tkinter import filedialog, ttk
    from concurrent.futures import ThreadPoolExecutor

    root = tk.Tk()
    root.title("GFEM  ·  STEP importer")
    root.geometry("940x620")
    root.minsize(820, 540)
    root.columnconfigure(0, weight=1)
    root.rowconfigure(1, weight=1)
    ttk.Label(root, text="Local STEP import    /    Bonded solids", font=("Segoe UI", 15, "bold"),
              padding=14).grid(row=0, column=0, sticky="w")
    center = ttk.Frame(root, padding=(14, 0, 14, 0))
    center.grid(row=1, column=0, sticky="nsew")
    center.rowconfigure(0, weight=1)
    center.columnconfigure(1, weight=1)
    form = ttk.Frame(center, padding=(0, 0, 16, 0))
    form.grid(row=0, column=0, sticky="nsw")
    form.columnconfigure(0, weight=1)
    view = ttk.Frame(center)
    view.grid(row=0, column=1, sticky="nsew")
    view.columnconfigure(0, weight=1)
    view.rowconfigure(0, weight=1)
    canvas = tk.Canvas(view, background="#eaf2fa", height=260, width=360, highlightthickness=0)
    canvas.grid(row=0, column=0, columnspan=2, sticky="nsew")
    detail = tk.Text(view, height=10, width=48, wrap="word", font=("Consolas", 10))
    detail.grid(row=1, column=0, sticky="ew")
    scroll = ttk.Scrollbar(view, command=detail.yview)
    scroll.grid(row=1, column=1, sticky="ns")
    detail.configure(yscrollcommand=scroll.set)
    status = tk.StringVar(value="Select a standalone STEP file. Processing stays on this computer.")
    ttk.Label(root, textvariable=status, wraplength=790, padding=12).grid(row=2, column=0, sticky="ew")
    state = {"busy": False, "preview": None, "project": None}
    pool = ThreadPoolExecutor(max_workers=1)

    def display(text):
        detail.configure(state="normal")
        detail.delete("1.0", "end")
        detail.insert("1.0", text)
        detail.configure(state="disabled")

    def choose():
        path = filedialog.askopenfilename(filetypes=[("STEP", "*.step *.stp")])
        if path:
            source.set(path)
            title.set(Path(path).stem)

    def entry(n, label, value="", choices=None):
        var = tk.StringVar(value=value)
        ttk.Label(form, text=label).grid(row=n, column=0, sticky="w", pady=(5, 1))
        if choices:
            box = ttk.Combobox(form, textvariable=var, values=choices, state="readonly", width=34)
        else:
            box = ttk.Entry(form, textvariable=var, width=37)
        box.grid(row=n+1, column=0, sticky="ew")
        return var

    source = entry(0, "STEP file")
    browse = ttk.Button(form, text="Browse…", command=choose)
    browse.grid(row=1, column=1)
    title = entry(2, "Project name")
    units = entry(4, "Source and size units", "mm", list(SCALE))
    element = entry(6, "Tetrahedra", "Tet4", ["Tet4", "Tet10"])
    size = entry(8, "Target size", "5")
    heal = entry(10, "Healing tolerance · blank to skip")
    local = entry(12, "Local sizes · e.g. Body_1=3, Face_5=2")
    ttk.Label(form, text="Check dimensions in mm before saving. Shared interfaces are bonded. Review material placeholders in Elements.",
              wraplength=305).grid(row=14, column=0, columnspan=2, sticky="w", pady=12)
    actions = ttk.Frame(form)
    actions.grid(row=15, column=0, columnspan=2, sticky="ew")

    def draw(event=None):
        canvas.delete("all")
        width, height = canvas.winfo_width(), canvas.winfo_height()
        model = state["project"]
        if not model:
            canvas.create_text(width/2, height/2, text="Mesh preview", fill="#3b5570")
            return
        m = model["parts"][0]["model"]
        xyz = [(0.8*x+0.6*y, 0.3*x-0.4*y-0.866*z, 0.52*x-0.693*y+0.5*z) for x, y, z in m["nodes"]]
        x, y, _ = zip(*xyz)
        cx, cy = (min(x)+max(x))/2, (min(y)+max(y))/2
        s = max(0.1, min((width-44)/(max(x)-min(x)), (height-44)/(max(y)-min(y))))
        faces = [[xyz[i] for i in f[:3]] for group in m["groups"].values() for f in group]
        for q in sorted(faces, key=lambda f: sum(p[2] for p in f)):
            pts = [(width/2+s*(u-cx), height/2+s*(v-cy)) for u, v, _ in q]
            canvas.create_polygon(pts, fill="#9fcae9", outline="#274766")

    canvas.bind("<Configure>", draw)

    def worker(cmd, inspect):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "preview.json"
            if not inspect:
                cmd.insert(3, str(path))
            process = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                                     creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            if process.returncode:
                raise ValueError((process.stderr.strip() or "Mesher failed").splitlines()[-1])
            report = json.loads(process.stdout.strip().splitlines()[-1])
            return report, None if inspect else json.loads(path.read_text(encoding="utf-8"))

    def invalidate(*_):
        state.update(project=None, preview=None)
        save.config(state="disabled")
        canvas.delete("all")
        display("Inspect CAD to list IDs, then preview the actual mesh.")
        status.set("Preview required before saving.")

    def update(job, inspect, settings):
        if not job.done():
            root.after(120, update, job, inspect, settings)
            return
        state["busy"] = False
        for ctl in (preview, inspect_btn, browse):
            ctl.config(state="normal")
        try:
            data, project = job.result()
            if current() != settings:
                raise ValueError("Inputs changed. Preview again.")
            if inspect:
                lines = ["Bodies · volume in mm³"]
                lines.extend(f"{b}  {v['measure']:.7g}  {v['label']}" for b, v in data["bodies"].items())
                lines.append("Faces · area in mm² · centroid in mm")
                for face, v in data["surfaces"].items():
                    pos = ", ".join(f"{x:.5g}" for x in v["centroid"])
                    lines.append(f"{face}  {v['measure']:.7g}  ({pos})  {', '.join(v['bodies'])}")
                lines.append("Edges")
                lines.append(", ".join("Edge_"+str(i) for i in data["edges"]))
                display("\n".join(lines))
                status.set("Entity IDs after fragmentation. Inspect again after changing healing.")
            else:
                lo, hi = data["bounds"]
                spans = " × ".join(f"{a-b:.7g}" for a, b in zip(hi, lo))
                display(f"{data['nodes']} nodes · {data['elements']} {data['type']}\n"
                        f"{data['groups']} face groups · {spans} mm\n"
                        + project["parts"][0]["model"]["notes"])
                state.update(project=project, preview=settings)
                draw()
                save.config(state="normal")
                status.set("Review projected corner triangles, body volumes and dimensions before saving.")
        except Exception as error:
            status.set(str(error))

    def current():
        return tuple(v.get() for v in variables)

    def launch(inspect):
        if state["busy"]:
            return
        if not source.get().strip():
            status.set("Choose a STEP file first.")
            return
        invalidate()
        cmd = [sys.executable, str(Path(__file__).resolve()), str(Path(source.get()).absolute()), "--units", units.get()]
        if heal.get().strip():
            cmd.extend(["--heal", heal.get().strip()])
        if inspect:
            cmd.append("--inspect")
        else:
            cmd.extend(["--size", size.get(), "--element", element.get(), "--title="+title.get()])
            if local.get().strip():
                for target in local.get().split(","):
                    cmd.extend(["--local", target.strip()])
        state["busy"] = True
        for ctl in (preview, inspect_btn, browse):
            ctl.config(state="disabled")
        status.set("Inspecting solids…" if inspect else "Generating and validating mesh…")
        update(pool.submit(worker, cmd, inspect), inspect, current())

    def write():
        if not state["project"] or current() != state["preview"]:
            status.set("Preview the current inputs first.")
            return
        path = filedialog.asksaveasfilename(title="Save a new GFEM project", defaultextension=".json",
                                            initialfile=Path(source.get()).stem+".json", filetypes=[("GFEM project", "*.json")])
        if not path:
            return
        try:
            with tempfile.TemporaryDirectory() as folder:
                tmp = Path(folder) / "saved.json"
                tmp.write_text(json.dumps(state["project"], allow_nan=False, separators=(",", ":"), ensure_ascii=False),
                               encoding="utf-8")
                publish(tmp, Path(path))
            status.set("Saved. In GFEM choose Project → Open and select "+path)
        except Exception as error:
            status.set(str(error))

    inspect_btn = ttk.Button(actions, text="Inspect CAD", command=lambda: launch(True))
    preview = ttk.Button(actions, text="Preview mesh", command=lambda: launch(False))
    save = ttk.Button(actions, text="Save project…", command=write, state="disabled")
    for widget in (inspect_btn, preview, save):
        widget.pack(side="left", padx=(0, 4))
    variables = [source, title, units, element, size, heal, local]
    for var in variables:
        var.trace_add("write", invalidate)
    display("Inspect CAD to list body, face and edge IDs. Choose Preview mesh before saving.")
    root.mainloop()
    pool.shutdown(wait=False)


if __name__ == "__main__":
    if len(sys.argv) == 1:
        desktop()
    else:
        main()

