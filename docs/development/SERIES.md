# ParaView time series

Run from the GFEM directory with Node and the built native/gfem.wasm. Substitute the numeric study ID from the saved project's studies list and a fresh directory path.

    node tools/cli/gfem-series.js project.json 2 results
    node tests/unit/test-gfem-series.js

Open results/study.pvd in ParaView, click Apply and use the animation controls. Each referenced VTU contains the undeformed mesh in mm and a TimeValue in seconds matching its PVD entry. Use Warp By Vector with displacement_mm and scale factor 1 for physical motion.

The exporter reruns one study and writes every frame emitted by the solver, including frames omitted from the browser preview. Solver-internal substeps without field output are excluded. Supported Project meshes contain only Tet4, Hex8 or Hex8I solids, subject to the solver's own element restrictions.

| Study | Fields |
| --- | --- |
| Transient structural, impact, FSI, viscoelastic relaxation | Nodal displacement_mm (translations only) |
| Moving fluid and solid | Nodal displacement_mm, cell pressure_MPa and cell is_fluid |
| Transient thermal | Nodal temperature_C, even when final structural coupling is enabled |

For moving fluid, threshold cell is_fluid to 1 before plotting pressure. Solid cells carry a zero placeholder. The separate FSI study emits solid motion only. A structural study linked to a thermal solution exports its motion history only.

Steady thermal studies, which omit `steps`, are refused before solving. Use tools/cli/gfem-run.js for their single result.

The parent directory must exist. Existing destinations are refused. Run with `--help` for usage. Exit code 0 indicates success, 2 a study that did not converge and 1 any other error. ASCII XML output is capped at 512 MiB total and 50,000 frames, with a 32 MiB project input limit. The index is written last. On error the exporter attempts to remove files it created and the empty directory. An interrupted process can leave partial files. Wait for a successful exit before opening the collection.
