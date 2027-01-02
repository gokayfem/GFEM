# GFEM workbench guide

GFEM is a research workbench for mechanical simulation. This guide tours its workspaces, walks through worked examples and explains how to run, build and verify it. See the [documentation index](README.md) for every topic and the [changelog](../CHANGELOG.md) for release history. Commands in this guide start at the repository root.

[Start](#start) · [Workspaces](#workspaces) · [Worked examples](#worked-examples) · [Display and navigation](#display-and-navigation) · [Command-line solvers](#command-line-solvers) · [Verify and rebuild](#verify-and-rebuild) · [Evidence and limits](#evidence-and-remaining-work)

## Start

[Open GFEM](https://gokayfem.github.io/GFEM/) in a modern browser with WebAssembly. For offline use, download [GFEM.html](https://github.com/gokayfem/GFEM/releases/latest/download/GFEM.html) (or the [GitHub Pages copy](https://gokayfem.github.io/GFEM/GFEM.html)) or build `dist/GFEM.html` with `npm run build`. The file embeds the compiled solver, shaders, examples, materials and interface. It needs no server, account, package manager or network. The Particle Fluids and Surface Meshing viewports require WebGL 2. Native binaries must be built separately. Only run builds you trust.

These links open a demonstration directly. The same fragments work on a local copy.

| Link | What opens |
| --- | --- |
| [`#stress`](https://gokayfem.github.io/GFEM/#stress) | The solved six-spoke rotor showing peak von Mises stress. Autosave is off. |
| [`#rotor`](https://gokayfem.github.io/GFEM/#rotor) | The same rotor showing displacement. It uses its own browser recovery storage. |
| [`#adaptive`](https://gokayfem.github.io/GFEM/#adaptive) | A Tet4 cantilever for local refinement. Autosave is off. |
| [`#media`](https://gokayfem.github.io/GFEM/#media) | The rotor in Media. Autosave is off. |
| [`#print`](https://gokayfem.github.io/GFEM/#print) | The Print workspace. |
| [`#examples`](https://gokayfem.github.io/GFEM/#examples) | The example browser. |

The rotor, adaptive and Media demonstrations leave your saved project untouched. Use **Save project** to keep edits made in a demonstration.

## Workspaces

Choose a workspace from the strip below the title bar. Open **Examples**, choose a workspace and a model, then select **Open**, or **Add to Project** for a Project study. In this guide, **Examples → Elements → Hertz** means that sequence. **Study guide** in the title bar lists what each task supports today and what is still missing.

| Workspace | What it runs |
| --- | --- |
| [Project](#project) | Parts, load cases and linked studies in one file, across 15 study types. |
| [Geometry Generation](#geometry-generation) | Curves and triangulated surfaces in millimetres, solid combinations and Hex8 volume meshes. |
| [Elements](#elements) | Static, stepped, transient and modal studies with 3D solids, plane stress or strain, axisymmetry, membranes, flat shells, beams, trusses, frames, springs and bushings. Axisymmetric models run separately. Material and analysis options depend on element type. |
| [Static Structural](#static-structural) | Parametric parts with Hex8 or Hex8I elasticity. Combine surface loads, thermal strain and gravity. Support choices depend on the part and include componentwise restraints, bonded elastic mounts and a driven pin with unilateral springs. Optionally assign a second bonded material. |
| [Particle Fluids](#particle-fluids) | Single-fluid 3D tank scenes with WCSPH, PBF or simplified DFSPH. Save JSON restarts and export particle fields as CSV or VTU. |
| [Surface Meshing](#surface-meshing) | Field-guided triangles, quad-dominant meshes or all quads from OBJ, presets or Elements geometry. Export OBJ or create a shell model. |
| [Print](#print) | Orientation, mesh checks, layer inspection and 3MF or STL export for fused filament printing. |
| [Imported Mesh](#imported-mesh) | Static Gmsh 4.1 ASCII Hex8 volumes and Quad4 exterior groups. Edit material by volume, multiply loaded regions and restraint components using the JSON editor. The solver reorders nodes when it reduces the band width. |
| [Dynamics](#fixed-demonstrations) | 96-element twisted cantilever under two pulses, 400 Newmark steps. Optional compliant stop on the average tip coordinate. Inspect energy error, first active sample and reaction. |
| [Thermal](#fixed-demonstrations) | Implicit transient conduction on a bar, transferred as cell-average eigenstrain to quasi-static elasticity. Compare released and restrained ends. |
| [Plasticity](#fixed-demonstrations) | Small-strain 3D von Mises plasticity with linear isotropic hardening. Newton iterations with analytical tangent, backtracking and committed history. A four-brick coupon checks against a uniaxial solution. |
| [Materials and Cyclic Loading](#fixed-demonstrations) | Illustrative material-point experiments for rotated orthotropy, neo-Hookean elasticity, generalized Maxwell shear relaxation and 1D hardening. |

**Media**, **Material library**, **Units** and **Assistant** open from the title bar.

### Project

Project keeps parts, load cases and studies together. Start from **Examples → Project**, create a part with **Build mesh** or bring in the current Elements case with **From Elements**. Choose an **Analysis type** and select **+ Study** to add another study on the same part.

Select a load or support in the model outline, such as **Force · Drive hole** or **Support · Hub bore**. The model highlights the scope and the inspector shows the assignment. Select **Edit load values…** or **Edit support…** to work beside the part. **Back** cancels an uncommitted edit. Changing an input invalidates the dependent results. Run the study again to update them.

- Edits apply to the part defaults or to the case chosen under **Loads and supports**. Studies that share that input share the change. Use **Capture load case** first to keep the original.
- **Setup → Edit in Elements** opens the case for face loads, supports and regions. **To Project** commits the change.
- **Combine loads…** creates a weighted snapshot of static cases with matching restraints.
- **Remesh…** previews a replacement mesh. **Rotate / move copy…** places an independent copy of an eligible case.
- **Save project** writes a portable input file. **Export result JSON** records inputs and computed fields. Reopen the input file.

| Analysis type | Guide |
| --- | --- |
| Structural analysis | [Elements](physics/ELEMENTS.md), [advanced cases](physics/ADVANCED.md), [pressure maps](workbench/PRESSURE-MAP.md) |
| Sparse natural frequencies | [Sparse modes](physics/SPARSE-MODES.md), [modal mass](physics/MODAL-MASS.md) |
| Harmonic frequency sweep | [Harmonic response](physics/HARMONIC.md) |
| Explicit impact | [Impact](physics/IMPACT-STUDY.md), [multiple pairs](physics/IMPACT-MULTI.md) |
| Cyclic solid plasticity | [Cyclic solids](physics/CYCLIC-SOLID.md) |
| Viscoelastic relaxation | [Viscoelasticity](physics/VISCO.md) |
| Material calibration | [Material study](physics/MATERIAL-STUDY.md) |
| Buckling and postbuckling | [Stability](physics/STABILITY.md) |
| Solid eigenbuckling | [Solid buckling](physics/SOLID-BUCKLING.md) |
| Arc-length continuation | [Arc length](physics/ARC.md) |
| 3D solid limit path | [Solid path](physics/SOLID-PATH.md) |
| Heat transfer | [Thermal studies](physics/THERMAL-STUDY.md) |
| Fluid–structure interaction | [Acoustic coupling](physics/FSI-STUDY.md) |
| Moving 3D fluid and solid | [Moving fluids](physics/MOVING-FLUID.md) |
| Convergence | [Convergence checks](physics/CONVERGENCE.md) |

**Part solver** in Setup offers optional iterative solvers for supported linear Tet4 and fully integrated Hex8 solids. **Auto** keeps the direct solver. See [solver eligibility](physics/PCG.md). Open **Run time** in Results for the worker time, time spent outside the worker and, for eligible solids, the assembly and recovery times. **reused linear system** means a load-only edit reused the prepared system. Run time and reuse status are separate from the physical results.

Project stores mechanics in mm, N, s, tonnes and MPa. See the [project workflow](workbench/PROJECT.md), [workspace controls](workbench/WORKSPACE.md), [mesh tools](workbench/MESH-TOOLS.md), [remesh transfer](workbench/PROJECT-REMESH.md), [transforms](workbench/TRANSFORM.md) and [SI conversion](physics/MIXED-SI.md).

### Geometry Generation

Model curves and triangulated surfaces in millimetres. The R7 radial engine opens first. It is a display assembly of overlapping shells. Choose **New** for a cylinder, or pick a shape type and edit **Shape** or its recipe JSON before selecting **Update geometry**.

Add modifiers, edit or sculpt the mesh and join closed shells with **Combine solids**. **Save recipe** keeps the editable scene. Export OBJ, STL or GLB, send a surface with **Open in Print**, or use **Volume mesh** to sample closed surfaces into a Hex8 grid for Project. Check the stepped boundaries that grid produces. See the [Geometry Generation guide](development/GEOMETRY.md).

### Elements

Elements provides 32 element types with 42 base static formulations and 3 B-bar variants. Start with **Lug · curved Tet10**, switch to **Tube · pressure cylinder** to explore volumetric locking or choose a specific element. **Open mesh / case** reads a Gmsh 4.1 ASCII mesh or an Elements JSON case.

Use **Regions** to assemble and assign a named patch. Edit **Properties** and **Conditions**, or edit the **JSON**, then select **Solve**. **Check model** inspects supports, individual forces and moments, connected components and sampled Jacobians. It also flags unused material defaults, repeated nodes in a load and reversed contact directions. Check the same Elements JSON from Node with `node src/project/model-check.js examples/lug.json`.

The [advanced case guide](physics/ADVANCED.md) covers equations, gravity, distributed remote loads, sections, layered shells, solid materials, discrete interfaces, contact, restart and transient response. Use JSON for settings the panel does not expose. Verify density in t/mm³ when enabling gravity or dynamics. The editor may supply a steel value for missing densities.

See [the element guide](physics/ELEMENTS.md) for supported shapes, connectivity, units and limitations, and [Regions and Model Check](workbench/WORKBENCH.md) for custom meshes. The [coverage table](audit/coverage.csv) lists partial analogues and unsupported vendor entries. This workspace has a separate case format and [an optional native command](development/NATIVE-ELEMENTS.md).

### Static Structural

The default case drives a pin 0.10 mm along X inside the small bore of a 120 mm connecting link. The large bore is fixed. After 0.02 mm of radial clearance, compression-only springs transfer force into the link. Open **Bore map** for the resulting pressures or **Balance** for the reactions. The default mesh gives about 8.63 kN along X at the driven bore. The separate bearing example prescribes 9.60 kN and distributes it as a half-cosine pressure.

Choose a link, hollow shaft or four-hole flange in **Examples → Static Structural** and edit dimensions in **Geometry**. In **Loads**, hover to preview a region and click to assign it. A drop-down also reaches hidden surfaces. **Compare** runs three mesh levels on these parts or six axial bar resolutions. **Mesh** shows the minimum corner scaled Jacobian and the element ID, and offers **Export mesh (.msh)**. This quality measure alone cannot establish validity. Use **Stress** or **Deformation** to view the solution.

Under **Mesh → Formulation**, choose **Hex8I · enhanced** to add nine incompatible modes inside each brick. These modes can reduce artificial stiffness in bending and are eliminated locally before the global solve. Compare both formulations at several mesh resolutions, especially on distorted cells. The results in [the static mechanics guide](physics/MECHANICS.md) use standard Hex8.

### Particle Fluids

Choose **Examples → Particle Fluids → Dam break** and select **Run**. Pause to inspect density or use **Save case** for a restart. The fluid cases use metres and seconds. Choose shaded spheres or flat field colors. See the [spatial guide](physics/SPATIAL.md#particle-fluids) and [particle display](media/PARTICLE-RENDER.md).

### Surface Meshing

Open a triangle or quad OBJ in millimetres, set the target edge length and select **Remesh**. **Preserve shape** keeps the source contours when the result would exceed the deviation limit. Check **Face quality** before exporting or using **Send to Elements** for a fresh, unloaded shell.

The [spatial guide](physics/SPATIAL.md) covers command-line examples, file formats, limits and comparisons with SPlisHSPlasH and Instant Meshes. Recorded [spatial results](reports/spatial-results.json) belong alongside those limits.

### Print

Load an undeformed part from another workspace or open an STL, OBJ or 3MF file. Choose a build direction or select **Find orientation**, review **Checks** and inspect the layers. **Export 3MF** and **Export STL** write geometry for your slicer. **Analysis** gives screening estimates for interlayer strength, cooling and printed stiffness. **Design** includes a cantilever, a lattice plate and [topology optimization between mounting pads](workbench/PRINT.md#optimize-a-web-between-mounting-pads) with custom loads and clearances. See [print preparation](workbench/PRINT.md).

### Imported Mesh

Open a Gmsh 4.1 ASCII file with Hex8 volumes and Quad4 exterior groups in millimetres, or try **Examples → Imported Mesh → Arch · Gmsh**. Assign a material, support and load in **Setup**. **Advanced JSON** handles several regions and loads. This workflow remains linear elastic. Results appear as cell contours on the undeformed exterior, with ranges computed over the whole volume.

### Fixed demonstrations

Dynamics, Thermal, Plasticity, Materials and Cyclic Loading run on fixed geometry or a single material point. Use them to explore a behavior. For your own mesh, use Elements or Project. Elements also supports orthotropic and neo-Hookean solids. See [the fixed thermal bar](physics/THERMAL-STUDY.md#thermal-tab--fixed-bar).

### Media

Select **Media** from any workspace. It offers live fluid simulation, proportional linear load response, cantilever topology optimization, recorded study playback, programmable surface colors, PBR lighting and path-traced stills. Export PNG, WebM, PNG sequences or GLB. Use **Back** to return to the engineering view.

Load cycling and deformation sweeps scale an existing result. Playback of a recorded study shows its saved states. See the [Media guide](media/MEDIA.md) and [what each source supplies](media/MEDIA-SOURCES.md).

### Material library and units

Open **Material library** in the title bar. Search for a grade such as **6061-T6**, select a source and condition, check the target region, then choose **Apply material**. In Elements, select **Solve** to recompute. Switch to **Materials** to inspect directional stiffness or **Thermal** to use a complete thermoelastic set. Vendor coverage is partial. See the [coverage and import guide](../materials/LIBRARY.md), [inventory](../materials/inventory.csv) and [data notices](../materials/NOTICES.md).

Choose **Units** for an offline converter. In Project, use **View units** in the status bar to switch plots, legends and supported readouts without rerunning the study. Enter a unit directly in supported editors, for example `0.8 kN`, `1 in` or `210 GPa`. See the [unit guide](workbench/UNITS.md) and [supported symbols](workbench/QUANTITIES.md).

### Assistant

**Assistant** keeps one conversation across workspaces. Type `/help` for local commands that inspect the project and stage edits. Review each proposal and choose **Apply** or **Discard**. Natural-language chat is optional. It needs the oh-my-pi companion running from a local checkout and is unavailable on the hosted site. See [Assistant setup](development/ASSISTANT.md).

## Worked examples

### Check a force balance

Choose **Examples → Project → Bonded bracket · combined loads**, then **Add to Project → Run study**. Inspect the applied and support forces in **Final resultants**. The [bracket walkthrough](workbench/PROJECT.md#run-a-model-and-check-the-forces) gives the expected values.

### Edit a load and refine a mesh

Open [the rotor demonstration](https://gokayfem.github.io/GFEM/#rotor) or choose **Examples → Project → Six-spoke rotor · drive load**. Go to **Setup → Edit load values…**, change one component, apply the change and run the study again.

Open [the adaptive cantilever](https://gokayfem.github.io/GFEM/#adaptive). In Results, choose a ranking and marked fraction. **Preview** lists the mesh changes, and **Apply to copy** creates a separate study. Run it and compare with the original. See the [refinement scope](physics/CONVERGENCE.md#local-tet4-refinement).

### Follow an equilibrium path

Choose **Examples → Project → Arc-length continuation**, then **Add to Project → Run study**. Click the equilibrium curve to see the arch at the nearest saved increment. More [Project examples](reports/RELEASE-0.12.md#what-to-try) cover modes, harmonic response, buckling, impact, heat and coupled flow.

### Contact and mesh sensitivity

In **Examples → Elements**, choose **Hard pin** for elastic contact with a rigid cylinder or **Hertz** for a line-contact check. **Slider** reverses a diagonal force under constant compression. **Two loads** demonstrates independent load histories. Equations and local restraints work in stepped and transient cases.

Compare **Hard pin**, **Hard pin · refined** and **Hard pin · dense** on 289, 496 and 1,543 quadratic tetrahedra. Select **Contact map** to unwrap the bore and click a sample to inspect its element. Select **Obstacle Z** in the history chart to track the vertical force. The force still varies with mesh size. See the [mesh and gap tolerance study](../examples/hard-study.json) for the measurements. Under **Conditions**, use **Rigid obstacles** to edit contact surfaces and **Node couplings** to tie displacements or add a rigid arm.

Select **Hard pin · local refinement** and change **Crown / bulk · mm** to solve on one of seven graded meshes. The selector transfers compatible named conditions and materials. It rejects nodal loads, point supports, equations and restart histories. **Built-in benchmark · pin mesh study** shows stored reference runs independently of your edits.

### Modes and connectors

Choose **Examples → Elements → Cantilever · natural frequencies**. Select a mode in the results to animate its shape and compare the effective mass along each axis. **Results JSON** and **Gmsh** export all requested modes. For a six-axis spring, choose **Bushing2** under **Members and surfaces**. See the [contact and CalculiX checks](reports/CHECKS-0.7.md) for benchmark assumptions and limitations.

### Plasticity and transients

In **Examples → Elements**, choose **Mechanics studies → Coupon yield and unload**. Expand **Advanced analysis** under **Properties** to see the load factors and J2 parameters. Play the displacement history. At the final zero load the 40 mm coupon retains 0.20 mm of extension. Choose **Cantilever pulse** for a time history or **Pin · lug contact** to inspect pressure and penetration on a rigid pin. The solution summary and element fields refer to the final frame.

Choose **Yielding · lug on pin** for contact with steel plasticity, **Dynamic press** for contact and yielding during a timed stroke or **Preloaded joint** to inspect separation and reclosure under a changing tensile load. The bolt model has two axial members. The press has a single brick. Neither resolves local stress concentrations. Interpret these cases as demonstrations.

For single-step linear statics, the **Multipliers · small** solver uses a pivoted solve with a maximum of 512 combined displacement and constraint unknowns. Use it to compare reaction work against the usual constraint elimination.

## Display and navigation

Drag to orbit around a fixed point. In Project, Static Structural, Elements, Particle Fluids and Surface Meshing, Shift-drag or middle-drag pans, the wheel zooms and **Fit** (the zoom-to-fit tool, or F, in Static Structural) frames the current angle. Long parts can extend past the viewport after rotation. Use **Fit** to bring them back. Imported Mesh and Dynamics use an angle-independent fit.

**Ctrl+K** finds commands, workspaces and examples. Drag pane dividers to resize, double-click to reset. **Shift+F** expands the graphics and **Escape** restores the layout. The **?** button explains the camera, keyboard shortcuts and solver limits. The [workspace guide](workbench/WORKSPACE.md) lists the Project shortcuts.

**Display** in Project and Elements controls resolution, feature edges, palette, lighting, isolines and PNG export. Choose **True scale** to remove display magnification. See the [rendering guide](media/RENDERING.md).

In Static Structural, use the model tree or ribbon to change the active editor. Click a result to see an element's eight stress tensors. Probe and mesh-quality IDs start at 1. Native files and CSV node IDs start at 0.

**Nodal average** extrapolates integration-point stress tensors to element corners, averages them equally at shared nodes in the same material, then evaluates von Mises. This display estimate can exceed the sampled maximum. **Element peak** uses the largest raw sample per element. Deformation scale affects the drawing only. Min and max markers can indicate points inside the solid. A PNG captures the current plot. VTU preserves raw stress samples.

The [interface review](workbench/UI-references.md) covers layout and review questions. The interface, icons and sample mesh are original.

## Bring your own geometry

The browser cannot read STEP directly. With Python, Tk, Node and the separate Gmsh package installed, `python tools/cad/gfem-cad.py` opens the [desktop STEP importer](workbench/CAD-IMPORT.md) and saves a Project file. A separate helper creates an [editable bored plate](workbench/STEP-BORE.md).

For a single solid, `python tools/cad/step-mesh.py part.step part.msh --size 3 --order 2` meshes one supported millimetre STEP solid with Tet10 elements. Use order 1 for Tet4. Open the resulting MSH in **Elements** and check dimensions, groups, materials and constraints.

## Command-line solvers

Node.js 22 or later is required. Use a new output path each time. Every tool in `tools/cli` accepts `--help`. Exit code 2 means a study did not converge and 1 means another error.

| Input | Command | Output |
| --- | --- | --- |
| Saved project | `node tools/cli/gfem-run.js examples/bracket.gfem.json 2 bracket-result.json` | Result JSON. Omit the study ID to list studies. |
| Several studies | `node tools/cli/gfem-batch.cjs project.json runs.json 2 5` | [Batch results](development/BATCH.md) |
| Study history | `node tools/cli/gfem-stream.js project.json 2 fields.ndjson` | [Every emitted frame](development/STREAM.md) |
| Study history | `node tools/cli/gfem-series.js project.json 2 results` | [ParaView time series](development/SERIES.md) |
| Fluid or surface preset | `node tools/cli/spatial-cli.cjs fluid dam 0.002 restart.json` | [Spatial output](physics/SPATIAL.md) |
| Brick deck from **Static Structural → Native** | `native/gfem file.gfem` | CSV on standard output. Requires only the executable and its shared library. |
| Mixed-element JSON from **Elements** | `node src/solver/native-elements.js case.json results.json` | A new JSON file. Requires Koffi and the native library. See [installation and usage](development/NATIVE-ELEMENTS.md). |

### Brick decks

`node src/io/case.js [preset 0-11 | case.json] [divisions]` writes a brick deck for a built-in or saved Static Structural case.

[Build the CLI](#verify-and-rebuild) first and keep the executable beside its shared library. Use **Native** in the editor, or run the included axial pull. On Windows use `.\native\gfem.exe` with `gfem.dll`.

```sh
native/gfem examples/pull.gfem > nodes.csv
native/gfem examples/pull.gfem --benchmark 200 > nodes.csv
```

Node IDs are zero-based. Displacements and reactions go to CSV. Residuals and optional timing go to stderr. The force on the restrained end in `examples/pull.gfem` should sum to −9,600 N in X. The extension is 0.017142857 mm. The CLI consumes already distributed forces. Keep the Static Structural JSON or original mesh and configuration as well to preserve physical selection and loading intent.

**GFEM1 format.** Whitespace separates every number. Use a decimal point and no byte-order mark. Start with `GFEM1 node_count cell_count`. Then supply one XYZ triple per node, one row per Hex8 of eight node IDs followed by E, ν, thermal strain and density, then one row per global DOF of restraint flag (0 free, 1 prescribed), displacement and applied force. DOFs are node-major XYZ. Cell corners use XYZ binary order with X fastest. Units must be consistent. The CLI respects input numbering, which may require a wider band than the mesh importer. Its array budget is 1 GiB.

**GFEM2 format.** Pin and bushing cases use the same layout with header `GFEM2 node_count cell_count`. After all DOFs, append one row `mode ex ey kr kt kz offset` per node. All prescribed Cartesian displacements must be zero. See [the kernel interface](development/ABI.md) for the row definitions. Reactions include spring forces. Standard error reports solid strain energy, joint energy, iterations and active node count separately. Every joint benchmark repeat includes the joint solve and its tangent factorizations.

**Hex8I decks.** Replace `GFEM1` by `GFEM1I` or `GFEM2` by `GFEM2I` to use enhanced bricks throughout the mesh. The uppercase I changes only the formulation. Connectivity, restraint and load records keep the same order. Static Structural selects the appropriate header on export.

### Dynamics on your own mesh

Run `node tools/cli/study.js examples/arch.msh examples/study.json arch-run` and open `arch-run/study.pvd` in ParaView. Use a new directory each time. See [transient Hex8 studies](physics/STUDIES.md) for group conditions, amplitudes, limits and units. Static VTU export from the editor includes displacement, reactions, applied forces, modulus and integration-point stresses. The mesh importer assumes mm. Static Structural moment inputs use N·m. Imported mesh couples use N·mm.

## Verify and rebuild

Use Node.js 22 or later (24 recommended).

```sh
npm run check
npm run build
npm test
npm run test:browser
```

`npm run build` writes `dist/GFEM.html` from the checked-in WebAssembly module. That file is not committed. `npm test` runs the solver suite on WebAssembly. `npm run test:browser` runs the whole browser suite with Playwright. Set `PLAYWRIGHT_MODULE` if Playwright is installed elsewhere and `BROWSER_CHANNEL` to choose a browser. Run one suite with `node tests/browser/ui-smoke.cjs`.

After building the native CLI, run these as well. Only the Blood tests run inside `native/`.

```sh
node scripts/verify.js
npm run test:native
python tests/native/test-native.py
node tests/benchmarks/benchmark.js
cd native
blood test --engine vm
cd ..
```

The optional Python checks load the native library. Blood is needed only to rebuild the kernels or run the language tests. See [the kernel interface](development/ABI.md). Source tests include reference samples for the annulus and twisted cantilever.

Use Blood **0.0.28**. The build scripts download nothing.

On Linux and macOS, with Blood, Clang, `wasm-ld` and Node on PATH:

```sh
sh native/build.sh
sh native/build.sh --wasm-only
```

The [CI workflow](../.github/workflows/verify.yml) runs the Linux build. `--wasm-only` skips the native build. Both build scripts refresh `native/wasm-manifest.json`, and `npm run check` fails when the Blood sources change without a rebuild. See [build, tests and releases](development/BUILD.md).

On Windows, a tested setup uses LLVM-MinGW UCRT x86-64 release 20261215 for native code, WASI SDK 35 for WebAssembly, and Node and Python on PATH. Substitute your installed directories.

```powershell
.\native\build.ps1 -Blood C:\tools\blood\bin\blood.exe -Mingw C:\tools\llvm-mingw -WasiSdk C:\tools\wasi-sdk
```

The portable Windows path uses genuine MinGW startup, TLS and stack-probe routines through a linker adapter. The alternative MSVC SDK path is supplied but unverified. Wasm uses optimization level 1 because the selected Clang 23.1.6 elicited a Blood loop-vectorization warning for higher settings. Native uses release optimization with a generic CPU target.

### Architecture

Blood implements continuum integration, Bushing2 stiffness, the modal eigensolver, matrix factorization and solves, iterative preconditioning, brick surface loads, joint iterations, stress and material updates, particle fluid steps, brick time integration and triangle measurements. JavaScript handles geometry, mixed-model setup and symbolic ordering, member and shell formulations, mixed surface loads, Newton iterations, mixed-model Newmark integration, studies and display. Physics runs on the CPU. GLSL on WebGL 2 draws the 3D views. WebGPU compute smooths shading normals in Geometry Generation. Native libraries expose the same Blood kernels as the browser.

## Evidence and remaining work

[The 0.7 workstream review](reports/WORKSTREAMS.md) distinguishes implemented capabilities and untested combinations across the 315 mechanics candidates. [Sparse timings](reports/sparse-performance.json) contain timings from one machine using `node tests/benchmarks/bench-sparse.cjs`. The [contact study](../examples/contact-study.json) varies both mesh and penalty stiffness. Reproduce it with `node tools/validation/contact-study.cjs`. Run `node tools/validation/hard-study.cjs` for the [three-mesh pin study](../examples/hard-study.json), `node tests/unit/test-hertz.js` for integrated pressure checks and `node tests/unit/test-slider.js` for frictional work.

- `node tests/native/test-cli.js` checks brick displacements, reactions, joint energy and active nodes against WebAssembly. `node tests/unit/test-hexi.js` checks warped cells, thermal strain, energy and bending. `node tests/unit/test-element-examples.js` exercises the mixed library. Run `node tests/native/test-native-elements.cjs` separately with Koffi installed to compare native and WebAssembly results.
- In [the pure-bending test](reports/bending.json), standard Hex8 underpredicted tip deflection by 43.86% on the coarsest mesh. Across all five resolutions, the largest Hex8I displacement error was below 9 × 10⁻¹³ mm against the analytical solution. This rectangular beam has ν = 0 and an exactly representable bending field. Reproduce the comparison with `python tools/validation/compare-bending.py native/gfem PATH_TO_CCX OUTPUT_DIR` (`native/gfem.exe` on Windows) and a CalculiX executable with SPOOLES support.
- `node tests/benchmarks/benchmark.js` uses the same 48-cell case and includes the JavaScript model adapter and result checks. It excludes display and starts after seven warmups. The baseline rebuilds a dense matrix each time. The Blood solver uses a narrow band and caches the factor for load edits. The measured improvement reflects both design changes. CPU timings do not predict performance on arbitrary topology. See the [0.18 measurements](reports/PERFORMANCE-0.18.md) and [0.14 comparison](reports/PERFORMANCE.md).
- The [moving-fluid benchmark](reports/MOVING-CHECK.md) remains sensitive to mesh resolution. The [enhanced-brick comparison](reports/DYNAMIC-CHECK.md) covers an optional inertia formulation on eligible affine meshes. Read the limits before using either method.
- All materials and loads here are illustrative. Equilibrium checks and reference agreement verify equations on discrete fixtures. The arched bar and coarse cantilever remain unconverged. Numerical accuracy and validation must be established for each quantity and operating regime.
- The brick solver's Bernstein determinant screen can reject valid ambiguous cells. General continuum elements in **Elements** use sampled geometry checks that can miss interior inversions. Neither check rules out overlap between unrelated cells. Elements supports selected nonlinear solids and connectors. Rigid obstacle contact uses fixed reference normals. The penalty law is frictionless. Elastic hard contact supports small-sliding Coulomb friction in stepped cases only. Project adds [explicit multibody pairs](physics/IMPACT-MULTI.md) and [tied moving fluid coupling](physics/MOVING-FLUID.md), and the [desktop importer](workbench/CAD-IMPORT.md) offers STEP healing. Implicit multibody contact, moving nonmatching interfaces and distributed or GPU physics solves remain open.
- The brick workflows use band storage. Elements can also use sparse Cholesky with symbolic fill or, for eligible solids, [iterative solvers](physics/PCG.md). These require a positive definite system after constraints. Memory and work depend on connectivity and ordering. GFEM has no industry certification. The benchmark stop models one generalized coordinate. Engagement times are quantized to steps.
- Further validation would require independent meshes, controlled time refinement and physical coupon and assembly measurements.

## Provenance

[Blood](https://github.com/anomalyco/blood/releases/tag/v0.0.28) provides the compiler and runtime. The camera helper comes from [Shader Skills](https://github.com/gokayfem/shader-skills/tree/2f6c4ab9c1bcb977e28c6a00fedfcc0575aec348). Upstream notices are in [notices/](../notices/) and [web/mit](../web/mit). See the [license](../LICENSE) and [material notices](../materials/NOTICES.md).
