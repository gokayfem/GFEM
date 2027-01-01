# GFEM Mechanical 0.18

Local research build for Windows x64 and the browser. **Start with dist/GFEM.html.** The HTML embeds the compiled solver, GLSL and interface. Open it in a modern WebAssembly browser. The Particle Fluids and Surface Meshing viewports require WebGL 2. It needs no server, account, package manager or network. Native binaries must be built separately. Only run builds you trust.

See the [documentation index](README.md) for a task-by-task guide. Commands in this guide start at the repository root. The release notes and logs below describe measurements from their original builds.

## New in 0.18

[Try the adaptive cantilever](../dist/GFEM.html#adaptive) · [Explore the live rotor](../dist/GFEM.html#media) · [Release notes and measurements](reports/PERFORMANCE-0.18.md)

Two optional structural solvers run multigrid and overlapping Schwarz preconditioning in Blood. Project can rank and split eligible tetrahedra from a current stress result. Preview lists the mesh changes before **Apply to copy** creates a separate study. The demos open without restoring or overwriting a saved project.

Media streams moving finite-element surfaces, limits queued preview draws and smooths camera motion over a fixed result. Large views can omit hidden triangle clusters from the color pass. Photo stores multiple triangles per hierarchy leaf.

[Solver eligibility and ABI](physics/PCG.md) · [Refinement scope](physics/CONVERGENCE.md) · [Browser log](reports/logs/verify-0.18-browser.txt) · [Solver and CAD log](reports/logs/verify-0.18.txt) · [Blood VM log](reports/logs/verify-blood-0.18.txt) · [Previous performance trial and research links](reports/PERFORMANCE-TRIAL.md)

## Simulation and media in 0.17

[Open the live rotor](../dist/GFEM.html#media) · [Media guide and implementation plan](media/MEDIA.md) · [Sources and limitations](media/MEDIA-SOURCES.md) · [Performance checks](media/MEDIA-PERFORMANCE.md) · [Browser log](reports/logs/verify-0.17-browser.txt) · [Solver and CAD log](reports/logs/verify-0.17.txt)

Select **Media** from any module. The workspace includes live fluid simulation, proportional linear load response, cantilever topology optimization, recorded study playback, programmable surface colors, PBR lighting and path-traced stills. Use **Back** to return to the engineering view. The demo opened with `#media` has autosave off to protect existing projects.

The interface runs locally in JavaScript and WebGL 2. It uses the existing Blood kernels. No new compiled solver binaries or project schema are required.

## Engineering units in 0.16

[Try the rotor](../dist/GFEM.html#rotor) · [Unit guide](workbench/UNITS.md) · [Supported symbols](workbench/QUANTITIES.md) · [Browser checks](reports/logs/verify-0.16-browser.txt) · [Solver and CAD checks](reports/logs/verify-0.16.txt)

Choose **Units** at the top of GFEM for an offline converter. In Project, use **View units** in the status bar to switch plots, legends and supported readouts without rerunning the study. Enter a unit directly in supported editors, for example `0.8 kN`, `1 in` or `210 GPa`. Project storage, file schemas and the compiled Blood solvers are unchanged from 0.15.

## Model outline and docked editing in 0.15

[Open the rotor demonstration](../dist/GFEM.html#rotor) · [Workspace guide](workbench/WORKSPACE.md) · [Edge checks](reports/logs/verify-0.15-browser.txt) · [CPU and CAD checks](reports/logs/verify-0.15.txt)

Select **Force · Drive hole** or **Support · Hub bore** in the Project outline. The model highlights the scope and the inspector shows the assignment. Select **Edit load values** or **Edit support** to work beside the part. Back cancels an uncommitted edit. Changing an input invalidates the dependent results. Run the study again to update them.

The 0.15 release changes the interface. The solver binaries and project format are unchanged from 0.14.

## Performance work in 0.14

[Benchmark results and limits](reports/PERFORMANCE.md) · [Batch runs](development/BATCH.md) · [Browser checks](reports/logs/verify-0.14-browser.txt) · [CPU and CAD checks](reports/logs/verify-0.14.txt) · [Blood tests](reports/logs/verify-blood-0.14.txt)

Open [the rotor demonstration](../dist/GFEM.html#rotor). Go to **Setup → Edit load values…**, change one component, apply the change and run the study again. Open **Run time** in Results for the worker time, time spent outside the worker and, for eligible solids, the assembly and recovery times. Look for **reused linear system**. Run time and reuse status are separate from the physical results.

The release also changes mesh import and construction, surface remeshing, sparse factorization, thermal and impact time stepping, particle neighborhoods, modal extraction, field playback and worker transfers. The [comparison with GFEM 0.13](reports/PERFORMANCE.md) covers selected workloads on one machine. Earlier guides and benchmarks describe the versions in their headings.

## GPU field display in 0.13

[Open the rotor demonstration](../dist/GFEM.html#rotor) or select **Examples → Project → Six-spoke rotor · drive load → Add to Project → Run study**. The standalone demo uses separate browser recovery storage. **Display** in Project and Elements controls resolution, feature edges, palette, lighting, isolines and PNG export. Choose **True scale** to remove display magnification. Particle Fluids offers shaded spheres and flat field colors.

[Rendering guide and benchmark](media/RENDERING.md) · [Browser checks](reports/logs/verify-0.13-browser.txt) · [Solver checks](reports/logs/verify-0.13.txt)

The Examples menu includes Project studies. These changes accelerate visualization. GFEM still runs its physics solvers on the CPU. The historical guides below describe the earlier releases.

## Mechanics and coupled studies in 0.12

Open **Examples → Project** and choose **Arc-length continuation**, then **Add to Project → Run study**. Click the equilibrium curve to see the arch at the nearest saved increment. The **Study guide** covers 38 tasks. Project has 28 examples across 15 study types.

[What's new, how to run it and remaining limitations](reports/RELEASE-0.12.md) · [Solver and Windows checks](reports/logs/verify-0.12.txt) · [Edge checks](reports/logs/verify-0.12-browser.txt)

The [moving-fluid benchmark](reports/MOVING-CHECK.md) remains sensitive to mesh resolution. The [enhanced-brick comparison](reports/DYNAMIC-CHECK.md) covers an optional inertia formulation on eligible affine meshes. Read the limits before using either method.

## Linked projects in 0.11

Go to **Examples → Project**, choose **Bonded bracket · combined loads**, then **Add to Project → Run study**. Inspect the applied and support forces in Results. Use **Setup → Edit in Elements** to change a face load or support. **To Project** commits the change.

[Start here for the project workflow, implementation status and remaining acceptance tests](workbench/PROJECT.md). The 0.11 Study guide covered 34 tasks. The [15 examples](../tests/browser/ui-project.cjs) span nine study types. Use [Save project](workbench/PROJECT.md) to keep a portable file. Separate logs cover [solver, CAD and native tests](reports/logs/verify-0.11.txt) and [browser checks](reports/logs/verify-0.11-browser.txt).

The sections below record earlier releases. Task counts and limitations in historical assessments describe their respective versions.

## Mechanical workflow in 0.10

Start with **Study guide** in the title bar to see which of 38 tasks are editable, limited to presets, external or missing. Open **Elements → Regions** to assemble and assign a named patch. Use **Check model** to inspect supports, individual forces and moments, connected components and sampled Jacobians. Check the same Elements JSON from Node with `node src/project/model-check.js examples/lug.json`.

Read the [engineering assessment and roadmap](reports/OVERHAUL.md), [Regions and Model Check guide](workbench/WORKBENCH.md), [solver verification](reports/logs/verify-0.10.txt) and [Edge checks](reports/logs/verify-0.10-browser.txt). Saved inputs with unknown fields, unsupported force offsets, ineffective restraints or incompatible prescribed velocities may now be rejected. Correct the reported input before solving. The 0.9 distribution remains available separately.

## Material library in 0.9

Open **Material library** in the title bar. Search for a grade such as **6061-T6**, select a source and condition, check the target region, then choose **Apply material**. In Elements, select **Solve** to recompute. Switch to **Materials** to inspect directional stiffness or **Thermal** to use a complete thermoelastic set.

There are 2,704 records, including 431 solid property sets from engineering sources and examples, 1,181 calculated crystal aggregates, 207 liquid states, 783 references and 102 behavior names. These counts include different conditions for the same material. Vendor coverage is partial. See the [coverage and import guide](../materials/LIBRARY.md), [inventory](../materials/inventory.csv), [data notices](../materials/NOTICES.md), [kernel checks](reports/logs/verify-0.9.txt) and [browser checks](reports/logs/verify-0.9-browser.txt).

## Camera controls in 0.8.1

Drag to orbit around a fixed point. In Static Structural, Elements, Particle Fluids and Surface Meshing, Shift-drag or middle-drag pans, the wheel zooms around the cursor, and **Fit** frames the current angle. Long parts can extend past the viewport after rotation. Use **Fit** to bring them back. Imported Mesh and Dynamics use an angle-independent fit.

This patch updates the viewer. All 0.8 physics kernels and case formats are unchanged. See the [Edge camera and UI tests](reports/logs/verify-camera.txt). Run `node tests/browser/ui-camera.cjs` and `node tests/browser/ui-other-camera.cjs` with Playwright and Edge installed.

## Try the 0.8 modules

Open **Particle Fluids → Dam break** and select **Run**. Pause to inspect density or save a restart. The fluid cases use metres and seconds. In **Surface Meshing**, open a triangle or quad OBJ in millimetres, set the target edge length and select **Remesh**. Check **Face quality** before exporting or sending a fresh, unloaded shell to **Elements**.

See [the spatial guide](physics/SPATIAL.md) for command-line examples, file formats, limits and comparisons with SPlisHSPlasH and Instant Meshes. Review the [0.8 test log](reports/logs/verify-0.8.txt) and [spatial results](reports/spatial-results.json) alongside those limits.

## Using the workspace

The default Static Structural case drives a pin 0.10 mm along X inside the small bore of a 120 mm connecting link. The large bore is fixed. After 0.02 mm of radial clearance, compression-only springs transfer force into the link. Open **Bore map** for the resulting pressures or **Balance** for the reactions. The default mesh gives about 8.63 kN along X at the driven bore. The separate bearing example prescribes 9.60 kN and distributes it as a half-cosine pressure.

Choose a link, hollow shaft or four-hole flange in **Examples → Static Structural** and edit dimensions in **Geometry**. In **Loads**, hover to preview a region and click to assign it. A drop-down also reaches hidden surfaces. **Compare** runs three mesh levels on these parts or six axial bar resolutions. **Mesh** shows the minimum corner scaled Jacobian and the element ID, and offers **Export .msh**. This quality measure alone cannot establish validity. Use **Stress** or **Deformation** to view the solution.

Under **Mesh → Formulation**, choose **Hex8I · enhanced** to add nine incompatible modes inside each brick. These modes can reduce artificial stiffness in bending and are eliminated locally before the global solve. Compare both formulations at several mesh resolutions, especially on distorted cells. The results in [the static mechanics guide](physics/MECHANICS.md) use standard Hex8.

Open **Elements** for 32 element types with 42 base static formulations and 3 B-bar variants. Start with the curved lifting lug, switch to **Tube** to explore volumetric locking or choose a specific element. Edit properties and conditions or edit the JSON and select **Solve**. Use [the element guide](physics/ELEMENTS.md) for supported shapes, connectivity, units and limitations. See [the coverage table](audit/coverage.csv) for partial analogues and unsupported vendor entries. This module has a separate case format and [an optional Windows x64 command](development/NATIVE-ELEMENTS.md).

### Explore the 0.7 analyses

Select **Elements → Hard pin · local refinement** and change **Crown / bulk · mm** to solve on one of seven graded meshes. The selector transfers compatible named conditions and materials. It rejects nodal loads, point supports, equations and restart histories. **Built-in benchmark · pin mesh study** shows stored reference runs independently of your edits. Open **Contact map** to inspect the bore.

Choose **Elements → Cantilever · natural frequencies**. Select a mode in the results to animate its shape and compare the effective mass along each axis. **Results JSON** and **Gmsh** export all requested modes. For a six-axis spring, choose **Bushing2** under **Members and surfaces**.

See the [0.7 contact and CalculiX checks](reports/CHECKS-0.7.md) for benchmark assumptions and limitations.

Compare **Hard pin**, **Hard pin · refined** and **Hard pin · dense** on 289, 496 and 1,543 quadratic tetrahedra. Select **Contact map** to unwrap the bore and click a sample to inspect its element. Select **Obstacle Z** in the history chart to track the vertical force. The force still varies with mesh size. See the [mesh and gap tolerance study](../examples/hard-study.json) for the measurements. Under **Conditions**, use **Rigid obstacles** to edit contact surfaces and **Node couplings** to tie displacements or add a rigid arm.

In **Elements**, choose **Hard pin** for elastic contact with a rigid cylinder or **Hertz** for a line-contact check. **Slider** reverses a diagonal force under constant compression. **Two loads** demonstrates independent load histories. Equations and local restraints now work in stepped and transient cases.

In **Elements**, select **Mechanics studies → Coupon yield and unload**. Expand **Advanced analysis** under **Properties** to see the load factors and J2 parameters. Play the displacement history. At the final zero load the 40 mm coupon retains 0.20 mm of extension. Choose **Cantilever pulse** for a time history or **Pin** to inspect pressure and penetration on a rigid pin. The solution summary and element fields refer to the final frame.

The [advanced case guide](physics/ADVANCED.md) covers equations, gravity, distributed remote loads, sections, layered shells, solid materials, discrete interfaces, contact, restart and transient response. Use JSON for settings the panel does not expose. Verify density in t/mm³ when enabling gravity or dynamics. The editor may supply a steel value for missing densities.

### Display and navigation

Use the model tree or ribbon to change the active editor. Drag pane dividers to resize, double-click to reset. The **?** button explains the camera, keyboard shortcuts and solver limits. Click a result to see an element's eight stress tensors. Probe and mesh-quality IDs start at 1. Native files and CSV node IDs start at 0.

**Nodal average** extrapolates integration-point stress tensors to element corners, averages them equally at shared nodes in the same material, then evaluates von Mises. This display estimate can exceed the sampled maximum. **Element peak** uses the largest raw sample per element. Deformation scale affects the drawing only. Min and max markers can indicate points inside the solid. A PNG captures the current plot. VTU preserves raw stress samples. Imported Mesh offers cell contours on the undeformed exterior, with ranges computed over the whole volume.

docs/workbench/UI-references.md covers interface layout and review questions. The interface, icons and sample mesh are original. For UI changes, run `node scripts/build-web.js` to rebuild the standalone page from the included WebAssembly module. With Playwright and Edge installed, run `node tests/browser/ui-smoke.cjs`. BROWSER_CHANNEL can specify another Chromium channel.

## Working paths

| Path | What it runs |
|---|---|
| Particle Fluids | Single-fluid 3D tank scenes with WCSPH, PBF or simplified DFSPH. Save JSON restarts and export particle fields as CSV or VTU. |
| Surface Meshing | Field-guided triangles, quad-dominant meshes or all quads from OBJ, presets or Elements geometry. Export OBJ or create a shell model. |
| Static Structural | Parametric parts with Hex8 or Hex8I elasticity. Combine surface loads, thermal strain and gravity. Support choices depend on the part and include componentwise restraints, bonded elastic mounts and a driven pin with unilateral springs. Optionally assign a second bonded material. |
| Elements | Static, stepped, transient and modal studies with 3D solids, plane stress or strain, axisymmetry, membranes, flat shells, beams, trusses, frames, springs and bushings. Axisymmetric models run separately. Material and analysis options depend on element type. |
| Imported Mesh | Static Gmsh 4.1 ASCII Hex8 volumes and Quad4 exterior groups. Edit material by volume, multiply loaded regions and restraint components using the JSON editor. Solver reorders nodes when it reduces the band width. |
| Dynamics | 96-element twisted cantilever under two pulses, 400 Newmark steps. Optional compliant stop on the average tip coordinate. Inspect energy error, first active sample and reaction. |
| Thermal | Implicit transient conduction on a bar, transferred as cell-average eigenstrain to quasi-static elasticity. Compare released and restrained ends. |
| Plasticity | Small-strain 3D von Mises plasticity with linear isotropic hardening. Newton iterations with analytical tangent, backtracking and committed history. A four-brick coupon checks against a uniaxial solution. |
| Materials and reversal | Illustrative material-point experiments for rotated orthotropy, neo-Hookean elasticity, generalized Maxwell shear relaxation and 1D hardening. The Imported Mesh workflow remains linear elastic. Elements also supports orthotropic and neo-Hookean solids. |

Blood implements continuum integration, Bushing2 stiffness, the modal eigensolver, matrix factorization and solves, brick surface loads, joint iterations, stress and material updates, and brick time integration. JavaScript handles geometry, mixed-model setup and symbolic ordering, member and shell formulations, mixed surface loads, Newton iterations, mixed-model Newmark integration, studies and display. GLSL handles the 3D setup and dynamics views. The Windows DLL exposes the same Blood kernels as the browser.

## Windows command-line solvers

| Input | Command | Output |
|---|---|---|
| Brick deck from **Static Structural → Native** | `native/gfem.exe file.gfem` | CSV on standard output. Requires only the executable and DLL. |
| Mixed-element JSON from **Elements** | `node src/solver/native-elements.js case.json results.json` | A new JSON file. Requires Node x64, Koffi and the DLL. See [installation and usage](development/NATIVE-ELEMENTS.md). |

### Brick decks

Build the CLI first and keep `native/gfem.exe` and `native/gfem.dll` together. Use **Native** in the editor, or run the included axial pull in PowerShell.

```powershell
.\native\gfem.exe examples\pull.gfem > nodes.csv
.\native\gfem.exe examples\pull.gfem --benchmark 200 > nodes.csv
```

Node IDs are zero-based. Displacements and reactions go to CSV. Residuals and optional timing go to stderr. The force on the restrained end in examples/pull.gfem should sum to −9,600 N in X. The extension is 0.017142857 mm. The CLI consumes already distributed forces. Keep the studio JSON or original mesh/config as well to preserve physical selection and loading intent.

**GFEM1 format.** Whitespace separates every number. Use a decimal point and no byte-order mark. Start with `GFEM1 node_count cell_count`. Then supply one XYZ triple per node, one row per Hex8 of eight node IDs followed by E, ν, thermal strain and density, then one row per global DOF of restraint flag (0 free, 1 prescribed), displacement and applied force. DOFs are node-major XYZ. Cell corners use XYZ binary order with X fastest. Units must be consistent. The CLI respects input numbering, which may require a wider band than the mesh importer. Its array budget is 1 GiB.

**GFEM2 format.** Pin and bushing cases use the same layout with header `GFEM2 node_count cell_count`. After all DOFs, append one row `mode ex ey kr kt kz offset` per node. All prescribed Cartesian displacements must be zero. See [the kernel interface](development/ABI.md) for the row definitions. Reactions include spring forces. Standard error reports solid strain energy, joint energy, iterations and active node count separately. Every joint benchmark repeat includes the joint solve and its tangent factorizations.

**Hex8I decks.** Replace `GFEM1` by `GFEM1I` or `GFEM2` by `GFEM2I` to use enhanced bricks throughout the mesh. The uppercase I changes only the formulation. Connectivity, restraint and load records keep the same order. The studio selects the appropriate header on export.

## Bring your own geometry

With Python and the separate Gmsh package installed, `python tools/cad/step-mesh.py part.step part.msh --size 3 --order 2` meshes one supported millimetre STEP solid with Tet10 elements. Use order 1 for Tet4. Open the resulting MSH in **Elements** and check dimensions, groups, materials and constraints. The standalone page cannot read STEP directly.

## Dynamics on your own mesh

With Node.js 20+ at the repository root, run `node tools/cli/study.js examples/arch.msh examples/study.json arch-run` and open `arch-run/study.pvd` in ParaView. Use a new directory each time. See docs/physics/STUDIES.md for group conditions, amplitudes, limits and units. Static VTU export from the editor includes displacement, reactions, applied forces, modulus and integration-point stresses. The current mesh importer assumes mm. Studio moment inputs use N·m. Imported mesh couples use N·mm.

## Verify and rebuild

```text
node scripts/verify.js
python tests/native/test-native.py
node tests/benchmarks/benchmark.js
cd native
blood test --engine vm
cd ..
```

Start at the repository root. Only the Blood tests run inside `native/`. The first needs Node 20+ and a locally built native CLI. Use `node scripts/verify.js --wasm-only` elsewhere. Python 3 is optional for the Windows DLL checks. Blood is needed only to rebuild or run the language tests. See docs/development/ABI.md for the interface. Source tests include reference samples for the annulus and twisted cantilever.

Use Blood **0.0.28**. A tested Windows setup uses LLVM-MinGW UCRT x86-64 release 20261215 for native code, WASI SDK 35 for WebAssembly, and Node and Python on PATH. Run the build script from the repository root.

```powershell
.\native\build.ps1 -Blood C:\tools\blood\bin\blood.exe -Mingw C:\tools\llvm-mingw -WasiSdk C:\tools\wasi-sdk
```

Substitute your installed directories. The build scripts download nothing. The portable Windows path uses genuine MinGW startup, TLS and stack-probe routines through a linker adapter. The alternative MSVC SDK path and Linux `sh native/build.sh` are supplied but unverified. Wasm uses optimization level 1 because the selected Clang 23.1.6 elicited a Blood loop-vectorization warning for higher settings. Native uses release optimization with a generic CPU target. To rebuild only the HTML from the existing Wasm and source run `node scripts/build-web.js`.

## Evidence and remaining work

[The 0.7 workstream review](reports/WORKSTREAMS.md) distinguishes implemented capabilities and untested combinations across the 315 mechanics candidates. [Sparse timings](reports/sparse-performance.json) contain timings for this machine from `node tests/benchmarks/bench-sparse.cjs`. The [0.6 verification log](reports/logs/verify-0.6.txt) includes browser and native tests. The [contact study](../examples/contact-study.json) varies both mesh and penalty stiffness. Reproduce it with `node tools/validation/contact-study.cjs`. Run `node tools/validation/hard-study.cjs` for the [three-mesh pin study](../examples/hard-study.json), `node tests/unit/test-hertz.js` for integrated pressure checks and `node tests/unit/test-slider.js` for frictional work.

In **Elements**, choose **Yielding · lug on pin** for contact with steel plasticity, **Dynamic press** for contact and yielding during a timed stroke or **Preloaded joint** to inspect separation and reclosure under a changing tensile load. The bolt model has two axial members. The press has a single brick. Neither resolves local stress concentrations. Interpret these cases as demonstrations.

For single-step linear statics, **Multipliers · small** uses a pivoted solve with a maximum of 512 combined displacement and constraint unknowns. Use it to compare reaction work against the usual constraint elimination.

- `node tests/native/test-cli.js` checks brick displacements, reactions, joint energy and active nodes against WebAssembly. `node tests/unit/test-hexi.js` checks warped cells, thermal strain, energy and bending. `node tests/unit/test-element-examples.js` exercises the mixed library. Run `node tests/native/test-native-elements.cjs` separately with Koffi installed to compare native and WebAssembly results.
- In [the pure-bending test](reports/bending.json), standard Hex8 underpredicted tip deflection by 43.86% on the coarsest mesh. Across all five resolutions, the largest Hex8I displacement error was below 9 × 10⁻¹³ mm against the analytical solution. This rectangular beam has ν = 0 and an exactly representable bending field. Reproduce the comparison with `python tools/validation/compare-bending.py native/gfem.exe PATH_TO_CCX OUTPUT_DIR` and a CalculiX executable with SPOOLES support.
- The first benchmark uses the same 48-cell case and includes the JavaScript model adapter and result checks. It excludes display and starts after seven warmups. The baseline rebuilds a dense matrix each time. The new solver uses a narrow band and caches the factor for load edits. The measured improvement reflects both design changes. CPU timings do not predict performance on arbitrary topology.
- All materials and loads here are illustrative. Equilibrium checks and reference agreement verify equations on discrete fixtures. The arched bar and coarse cantilever remain unconverged. Numerical accuracy and validation must be established for each quantity and operating regime.
- The brick solver's Bernstein determinant screen can reject valid ambiguous cells. General continuum elements in **Elements** use sampled geometry checks that can miss interior inversions. Neither check rules out overlap between unrelated cells. Elements supports selected nonlinear solids and connectors. Rigid obstacle contact uses fixed reference normals. The penalty law is frictionless. Elastic hard contact supports small-sliding Coulomb friction in stepped cases only. See [GFEM 0.12](reports/RELEASE-0.12.md) for explicit multibody pairs, external STEP healing and tied moving fluid coupling. Implicit multibody contact, moving nonmatching interfaces and distributed or GPU physics solves remain open.
- The brick workflows use band storage. Elements can also use sparse Cholesky with symbolic fill. Both require a positive definite system after constraints. Memory and work depend on connectivity and ordering. This build has no industry certification. The benchmark stop models one generalized coordinate. Engagement times are quantized to steps.
- Further validation would require independent meshes, controlled time refinement and physical coupon and assembly measurements.

## Provenance

[Blood](https://github.com/anomalyco/blood/releases/tag/v0.0.28) provides the compiler and runtime. The camera helper comes from [Shader Skills](https://github.com/gokayfem/shader-skills/tree/2f6c4ab9c1bcb977e28c6a00fedfcc0575aec348). Upstream notices are included under notices and web. See the [license](../LICENSE) and [material notices](../materials/NOTICES.md).

