# Project workflow

This guide records the 0.11 workflow and test results. See [GFEM 0.12](../reports/RELEASE-0.12.md) for changes to geometry editing, SI conversion, material laws, modes, stability, loads, contact and coupling.

[Download the offline workbench](https://github.com/gokayfem/GFEM/releases/latest/download/GFEM.html) · [Build and runtime notes](../../README.md) · [Study guide data](../../web/assets/tasks.json) · [Original assessment](../reports/OVERHAUL.md)

## Run a model and check the forces

1. Open **Examples → Project**, select **Bonded bracket · combined loads**, then **Add to Project → Run study**. This appends a steel wall bonded to an aluminum base with a rectangular cutout. The 696 Hex8 cells share nodes at the interface.
2. In **Results**, check the final resultants. The 150 N end force and opposing 0.04 MPa side pressure give +114 N along X. The fixed underside returns −114 N. The load moments at the origin are +5100 N·mm about Y and −1710 N·mm about Z. Peak motion is 0.005247 mm. Use **Peak von Mises** and **Peel** to inspect cells. The field shows peak sampled stress per cell. Local stresses near the corner and restraint need a refinement study.
3. In **Setup**, set **Moment origin** to (0, 0, 10) mm. Run again. The applied Y moment should be 3960 N·mm. Displacement should stay unchanged.
4. Use **Capture load case** before trying a variation. **Edit in Elements** opens the selected case. In **Regions**, select a patch by picking facets or using a plane. Assign a force, pressure or support. **Material cells** assigns an existing material to a cell set. Check the model and use **To Project** to update the linked part or case. **From Elements** adds an independent copy.
5. Add another study on the same part to reuse a case. **Combine loads…** creates a weighted snapshot of static cases with matching restraints. Editing the sources later leaves the snapshot unchanged. Check force *and* moment after every change.

The ledger uses reference coordinates. It separates applied, support, obstacle, ground and negative inertia/damping terms. Shared support nodes are counted once. Constraint equation forces can contain internal transfers. Deformed moment arms and separate forces per equation remain open.

For stepped and transient histories, **Peak translation** covers every solved frame, while energy, free residual and element fields describe the final frame. Transient runs add **Relative energy residual**, the largest energy residual over the largest energy in the run, and warn above 1%.

## Other starting points

- **Build mesh** creates Cartesian bonded bodies with cuts and local spacing or a straight swept sleeve. Replace placeholder material values. **Remesh…** previews eligible transfers. Changing shape or the sleeve's hoop division count requires a new part. [Geometry](MESH-TOOLS.md) · [Transfer checks](PROJECT-REMESH.md)
- For STEP, use the separate [desktop importer](CAD-IMPORT.md) with Python, Tk, Gmsh and Node. Check input length units, shared faces and volume before opening the exported project. The HTML runs independently of the importer.
- **Thermal softening** links a heat study, a material table and a structural study on the same part. Run the structural study to evaluate its sources. The current link uses final cell-mean temperature and a fixed rate. Structural tables reject extrapolation. Heat-capacity and conductivity tables hold endpoint values.
- Open the [thermal interface example](../../examples/thermal-interface.gfem.json) and select **Interfaces…**. Its 200 mm² seam conducts 5 W with a 50 K temperature jump. Use separate coincident face groups with matching planar linear facets.
- For **Explicit impact**, set **Pause at step** to 55. Run, choose **Attach checkpoint**, then **Save project**. Open that file and run to continue. Clear the checkpoint before changing the physical inputs. Field playback covers the resumed segment. Scalar curves cover the whole run. **Cancel run** discards progress.

## Save and reproduce

**Save project** writes the versioned inputs, including attached impact checkpoints. **Export result JSON** records the inputs, study ID and computed fields together. Use the input file for reopening. Browser autosave depends on browser storage availability and the file location. Watch the storage indicator. Undo keeps up to ten input changes. Eight recent results can remain in memory. Changed dependencies invalidate cached results. A closed tab loses its result cache.

### Autosave and recovery

Autosave writes to local storage. A project that exceeds that quota is stored in IndexedDB instead. If autosave fails, or another tab has changed the saved project, a banner appears above the workspace and the browser warns before the page closes with unsaved edits. **Save project** or **Download project** clears the warning. An autosave that cannot be read is left untouched. Use **Download unreadable save** to keep its contents, or **Discard and resume autosave** to replace it.

**New**, **Open** and **Replace Project** from Geometry Generation keep the replaced project in one recovery slot that survives a reload. **Restore previous project** brings it back and moves the current project into that slot. **Discard** forgets the kept copy. Empty projects are not kept. The `#media`, `#stress` and `#adaptive` demos keep this copy only until the page closes.

Project uses mm, N, s, tonne and MPa for mechanics. Heat properties use the units printed in Setup. **SI case** converts eligible linear continuum cases to m, N and kg, with a format tag for reimport. A raw Elements file is assumed to use mechanical units. The project reader rejects unknown schema versions. Some older workspaces still have separate file formats.

From the extracted bundle, list studies and execute one into a new file.

```sh
node tools/cli/gfem-run.js examples/bracket.gfem.json
node tools/cli/gfem-run.js examples/bracket.gfem.json 2 bracket-result.json
```

Add `--native` to run the available native kernels through Koffi. Both paths use JavaScript study drivers and some JavaScript formulations. Exit code 2 means the refinement target was missed. Existing output files are protected. Input files are limited to 32 MiB. Projects allow up to 64 parts, 64 cases and 64 studies, 50,000 nodes and 40,000 elements in total. Individual Elements cases allow at most 12,000 nodes, 10,000 elements and ten million local matrix entries. Individual studies impose further limits.

## Implementation and next acceptance tests

This release has working paths for all seven areas in the original assessment. The next tests below describe outstanding work in dependency order. Their results are still unknown.

| Area | Implemented in 0.11 | Next acceptance test |
| --- | --- | --- |
| 1. Shared project | Parts, case references, linked studies, dependency checks, SI case conversion, undo and recovery. | Migrate a project between schema versions and convert a mixed beam, shell and solid assembly with all histories and material data intact. |
| 2. Geometry and meshing | STEP healing and local sizing in the desktop tool. Cartesian cuts, sleeves, cell sets, preview and guarded remeshing in the workbench. | Edit a lug bore, regenerate three meshes and recover its named load and material regions. Deleting the bore must block the solve. General sweeps, instances, boundary layers and persistent CAD face selection remain open. |
| 3. Loads and constraints | Case snapshots, weighted static combinations, force and moment histories by support and selectable moment origin. | Rotate an assembly carrying two independent load histories, gravity and an eccentric remote load. Reconcile equation forces and moments about two moving origins. |
| 4. [Materials](../physics/MATERIAL-STUDY.md) | Bilinear uniaxial calibration, temperature and rate tables, cellwise thermal softening and [Maxwell creep and relaxation](../physics/VISCO.md). | Fit independent measured loading and unloading curves. Verify dissipated work and numerical tangents before adding cyclic hardening, finite-strain plasticity and damage to coupled histories. |
| 5. [Contact and dynamics](../physics/IMPACT-STUDY.md) | Explicit sliding of a deformable Tet4 pair with friction, follower pressure and checkpointing. [Planar frame buckling and truss snap-through](../physics/STABILITY.md). | Resolve edge crossings and multiple contacts. Compare penetration, work and restitution under independent mesh and time refinement. Trace a 3D solid through a limit point. |
| 6. Scale and verification | [Blood PCG](../physics/PCG.md) for eligible linear solids, [sparse modes](../physics/SPARSE-MODES.md), [space or time refinement](../physics/CONVERGENCE.md). | Resolve the enhanced-brick mode mismatch. Benchmark peak memory, rendering and solver stages on irregular meshes. Indefinite systems, streamed results, GPU and distributed solves remain open. |
| 7. [Heat](../physics/THERMAL-STUDY.md) and [fluid–structure interaction](../physics/FSI-STUDY.md) | Steady and transient heat, interface resistance, expansion and reciprocal coupling of a 1D acoustic column to an elastic face. | Verify heat and mechanical interface work on nonmatching moving surfaces. A moving 3D fluid domain and coupled SPH remain open. |

## Evidence and limits

- [Windows, WebAssembly and CAD checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.11.txt) · [Edge interface checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.11-browser.txt) · [CLI inputs](../../examples/bracket.gfem.json)
- [CalculiX 2.24 sparse comparisons](../audit/ccx-sparse-11.json) · [Dense comparisons](../audit/ccx-dense-11.json). On the 64 × 1 × 1 Hex8I beam, the sixth frequencies differ by **14.12%** and the shapes correlate poorly. On a separate sequence refined in all directions, the largest difference drops to 0.198%. Compare shape and frequency together. Equal rank alone does not identify a mode.
- [CPU measurements](../audit/pcg-timings.json). On 864 bricks, WebAssembly took 78 ms with PCG and 203 ms with sparse direct solution for preparation, assembly and one solve. Recovery and display are excluded. Direct solution was faster on the smallest mesh.
- Rebuild the browser file with `node scripts/build-web.js`. Use `node scripts/verify.js --wasm-only` for the bundled module. The full suite requires a locally built CLI. A [CI workflow](../../.github/workflows/verify.yml) runs on GitHub. See the [license](../../LICENSE) for the original GFEM code. [Material notices](../../materials/NOTICES.md) remain in force.

This is a local research build. Measurements and reference comparisons apply to the named cases. Validate loads, boundary conditions, material state and mesh and time resolution for the model you intend to use.
