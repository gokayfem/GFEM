# Changelog

Release notes for GFEM. Each entry describes its own build, including counts, limitations and measurements. Historical reports and logs refer to the original measurements, with names updated for this distribution. Logs from before 0.18 are kept in the repository history. For current instructions, see the [workbench guide](docs/GUIDE.md).

## Unreleased

### Geometry

- Loft, sweep and revolve examples have finer profiles. Geometry Generation, Media and GLB use consistent shading across curved faces and retain sharp chamfers.

- Smoothed implicit bore rims and ellipsoid blends now use shared normals and local mesh refinement. Rebuild saved recipes to update the surface. Triangle counts and measured dimensions can change slightly.

- Implicit surfaces keep sharp edges and corners, and each side of a crease is shaded separately in Geometry Generation and Media. Saved recipes rebuild with slightly different geometry.

### Print

- [Optimized web](docs/workbench/PRINT.md#optimize-a-web-between-mounting-pads) fits curved, tapered ribs between mounting pads for multiple load cases. Edit the design in Print or run the same brief in Node. Review the density history, the fitted area and a second stiffness check on the original grid.

- Design offers an 18 × 9 × 9 SIMP solve alongside the 10 × 5 × 5 grid. Optional density interpolation produces an audited surface for preview and export. Reanalyse the extracted part before use.

### Assistant

- Set `GFEM_OMP_THINKING` to request a specific reasoning level from the selected OMP model.

## 0.19.0

### Solver and studies

- Project remeshing works again in the browser. A duplicate global name had replaced its module.
- **Peak translation** covers every solved frame. Transient results report the relative energy residual and warn above 1%.
- Delayed support motion starts from rest. `transient.supportRate` sets the initial rate explicitly.
- Nonlinear and transient steps refine weakly loaded equations that a much larger force elsewhere could mask.
- Model Check flags unused material defaults, repeated load nodes and reversed contact planes. An interface spring whose `dir` opposes its axis is rejected.
- Time convergence monitors rotations and scales components separately. It no longer passes when nothing moves.
- Harmonic response includes a residual static correction and extra samples around resonances.
- Material calibration rejects fits that noise in elastic data could explain.
- Impact studies use a bounding-volume search and a timestep bound that scales to larger meshes.
- Repeated solves reuse factors kept in WebAssembly memory.

### Geometry, import and printing

- Adaptive refinement accepts imported Gmsh and STEP meshes.
- Sweeps and solidified walls keep their thickness at corners and folds. Saved recipes may rebuild with slightly different geometry.
- Imports report skipped Gmsh groups and OBJ records, and enforce the solver's mesh limits.
- The G-code preview draws arcs, honors a bare `G92` and keeps skipped-motion warnings visible.
- The slicer bridge has a timeout, validates its output and rejects embedded 3MF configuration.
- Layer previews handle sections with many islands.

### Workbench

- **Restore previous project** recovers a replaced project after a reload. Large projects are stored in IndexedDB and autosave failures are shown prominently.
- Elements and Geometry drafts are autosaved and can be restored.
- Viewports support keyboard orbit, pan, zoom and probing, two-finger touch gestures, and Cmd shortcuts on macOS. Focus survives edits.
- The run button stays visible on phones.
- Fluids, Surface Meshing, Print and Dynamics recover from WebGL context loss, and the Combine solids dialog releases its context.
- The refinement comparison runs in a worker, and geometry undo reuses built meshes.

### Assistant

- The provider and model are shown before the first prompt is sent.
- Turns are limited to five minutes and 40 tool calls. Stopping waits for the server, and rejected messages return to the composer.
- The companion server and MCP bridge have automated tests.

### Materials

- Implausible derived Poisson ratios for five copper alloys are withheld.
- 30 doubtful records are marked provisional and need confirmation.
- Every record carries attribution, which is kept in saved models. [Third-party notices](notices/README.md) map each component to its license.

### Build and command line

- Command-line tools share `--help`, argument checks and exit codes.
- The hosted page loads large assets separately, and both builds include a Content Security Policy.
- Deployment waits for the regression checks. CI compares the committed WebAssembly module with a fresh build.
- The native library can be called on Linux and macOS.
- `dist/GFEM.html` is no longer committed. `npm run build` produces it, and the offline download is attached to [GitHub Releases](https://github.com/gokayfem/GFEM/releases/latest/download/GFEM.html).
- `npm run test:browser` runs the whole browser suite.
- `native/build.sh` supports Linux and macOS and accepts `--wasm-only`.
- The minimum Node.js version is 22. Node.js 24 is recommended.
- The [workbench guide](docs/GUIDE.md) is organized by workspace. Release notes moved to this changelog.

## 0.18

[Adaptive cantilever](https://gokayfem.github.io/GFEM/#adaptive) · [Live rotor](https://gokayfem.github.io/GFEM/#media) · [Release notes and measurements](docs/reports/PERFORMANCE-0.18.md) · [Browser log](docs/reports/logs/verify-0.18-browser.txt) · [Solver and CAD log](docs/reports/logs/verify-0.18.txt) · [Blood VM log](docs/reports/logs/verify-blood-0.18.txt)

The initial 0.18 module retains the solver instructions and data from the previous release. Its 41 solver exports were renamed to `gfem_*`. Native clients must rebuild against `gfem.h`.

Two optional structural solvers run multigrid and overlapping Schwarz preconditioning in Blood. Project can rank and split eligible tetrahedra from a current stress result. Preview lists the mesh changes before **Apply to copy** creates a separate study. The demos open without restoring or overwriting a saved project. See [solver eligibility](docs/physics/PCG.md) and [refinement scope](docs/physics/CONVERGENCE.md).

Media streams moving finite-element surfaces, limits queued preview draws and smooths camera motion over a fixed result. Large views can omit hidden triangle clusters from the color pass. Photo stores multiple triangles per hierarchy leaf.

Additions published after the initial 0.18 release:

- [Geometry Generation](docs/development/GEOMETRY.md) for curves, surfaces, solid combinations and volume meshes.
- A persistent [Assistant](docs/development/ASSISTANT.md) with local commands, optional oh-my-pi chat, image input and external MCP access.
- A [Print](docs/workbench/PRINT.md) workspace with geometry checks, layer analysis, design examples and slicer exchange.
- Shape-preserving surface remeshing, shared workspace controls and a gallery of shader examples.

## 0.17 · Simulation and media

[Live rotor](https://gokayfem.github.io/GFEM/#media) · [Media guide](docs/media/MEDIA.md) · [Sources and limitations](docs/media/MEDIA-SOURCES.md) · [Performance checks](docs/media/MEDIA-PERFORMANCE.md) · [Browser log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.17-browser.txt) · [Solver and CAD log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.17.txt)

Select **Media** from any module. The workspace includes live fluid simulation, proportional linear load response, cantilever topology optimization, recorded study playback, programmable surface colors, PBR lighting and path-traced stills. Use **Back** to return to the engineering view. The demo opened with `#media` has autosave off to protect existing projects.

The interface runs locally in JavaScript and WebGL 2. It uses the existing Blood kernels. No new compiled solver binaries or project schema are required. A later [performance trial](docs/reports/PERFORMANCE-TRIAL.md) explored rendering changes.

## 0.16 · Engineering units

[Rotor](https://gokayfem.github.io/GFEM/#rotor) · [Unit guide](docs/workbench/UNITS.md) · [Supported symbols](docs/workbench/QUANTITIES.md) · [Browser checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.16-browser.txt) · [Solver and CAD checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.16.txt)

Choose **Units** at the top of GFEM for an offline converter. In Project, use **View units** in the status bar to switch plots, legends and supported readouts without rerunning the study. Enter a unit directly in supported editors, for example `0.8 kN`, `1 in` or `210 GPa`. Project storage, file schemas and the compiled Blood solvers are unchanged from 0.15.

## 0.15 · Model outline and docked editing

[Rotor](https://gokayfem.github.io/GFEM/#rotor) · [Workspace guide](docs/workbench/WORKSPACE.md) · [Edge checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.15-browser.txt) · [CPU and CAD checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.15.txt)

Select **Force · Drive hole** or **Support · Hub bore** in the Project outline. The model highlights the scope and the inspector shows the assignment. Select **Edit load values** or **Edit support** to work beside the part. Back cancels an uncommitted edit. Changing an input invalidates the dependent results. Run the study again to update them.

The 0.15 release changes the interface. The solver binaries and project format are unchanged from 0.14.

## 0.14 · Performance work

[Benchmark results and limits](docs/reports/PERFORMANCE.md) · [Batch runs](docs/development/BATCH.md) · [Browser checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.14-browser.txt) · [CPU and CAD checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.14.txt) · [Blood tests](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-blood-0.14.txt)

Open [the rotor demonstration](https://gokayfem.github.io/GFEM/#rotor). Go to **Setup → Edit load values…**, change one component, apply the change and run the study again. Open **Run time** in Results for the worker time, time spent outside the worker and, for eligible solids, the assembly and recovery times. Look for **reused linear system**. Run time and reuse status are separate from the physical results.

The release also changes mesh import and construction, surface remeshing, sparse factorization, thermal and impact time stepping, particle neighborhoods, modal extraction, field playback and worker transfers. The [comparison with GFEM 0.13](docs/reports/PERFORMANCE.md) covers selected workloads on one machine.

## 0.13 · GPU field display

[Rendering guide and benchmark](docs/media/RENDERING.md) · [Browser checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.13-browser.txt) · [Solver checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.13.txt)

Open [the rotor demonstration](https://gokayfem.github.io/GFEM/#rotor) or select **Examples → Project → Six-spoke rotor · drive load → Add to Project → Run study**. The standalone demo uses separate browser recovery storage. **Display** in Project and Elements controls resolution, feature edges, palette, lighting, isolines and PNG export. Choose **True scale** to remove display magnification. Particle Fluids offers shaded spheres and flat field colors.

The Examples menu includes Project studies. These changes accelerate visualization. GFEM still runs its physics solvers on the CPU.

## 0.12 · Mechanics and coupled studies

[What's new, how to run it and remaining limitations](docs/reports/RELEASE-0.12.md) · [Solver and Windows checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.12.txt) · [Edge checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.12-browser.txt)

Open **Examples → Project** and choose **Arc-length continuation**, then **Add to Project → Run study**. Click the equilibrium curve to see the arch at the nearest saved increment. The **Study guide** covers 38 tasks. Project has 28 examples across 15 study types.

The [moving-fluid benchmark](docs/reports/MOVING-CHECK.md) remains sensitive to mesh resolution. The [enhanced-brick comparison](docs/reports/DYNAMIC-CHECK.md) covers an optional inertia formulation on eligible affine meshes. Read the limits before using either method.

## 0.11 · Linked projects

[Project workflow, implementation status and acceptance tests](docs/workbench/PROJECT.md) · [Solver, CAD and native tests](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.11.txt) · [Browser checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.11-browser.txt)

Go to **Examples → Project**, choose **Bonded bracket · combined loads**, then **Add to Project → Run study**. Inspect the applied and support forces in Results. Use **Setup → Edit in Elements** to change a face load or support. **To Project** commits the change.

The 0.11 Study guide covered 34 tasks. The 15 examples span nine study types. Use **Save project** to keep a portable file.

## 0.10 · Mechanical workflow

[Engineering assessment and roadmap](docs/reports/OVERHAUL.md) · [Regions and Model Check guide](docs/workbench/WORKBENCH.md) · [Solver verification](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.10.txt) · [Edge checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.10-browser.txt)

Start with **Study guide** in the title bar to see which of 26 tasks are editable, limited to presets, external or missing. Open **Elements → Regions** to assemble and assign a named patch. Use **Check model** to inspect supports, individual forces and moments, connected components and sampled Jacobians. Check the same Elements JSON from Node with `node src/project/model-check.js examples/lug.json`.

Saved inputs with unknown fields, unsupported force offsets, ineffective restraints or incompatible prescribed velocities may now be rejected. Correct the reported input before solving.

## 0.9 · Material library

[Coverage and import guide](materials/LIBRARY.md) · [Inventory](materials/inventory.csv) · [Data notices](materials/NOTICES.md) · [Kernel checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.9.txt) · [Browser checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.9-browser.txt)

Open **Material library** in the title bar. Search for a grade such as **6061-T6**, select a source and condition, check the target region, then choose **Apply material**. In Elements, select **Solve** to recompute. Switch to **Materials** to inspect directional stiffness or **Thermal** to use a complete thermoelastic set.

There are 2,704 records, including 431 solid property sets from engineering sources and examples, 1,181 calculated crystal aggregates, 207 liquid states, 783 references and 102 behavior names. These counts include different conditions for the same material. Vendor coverage is partial.

## 0.8.1 · Camera controls

[Edge camera and UI tests](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-camera.txt)

Drag to orbit around a fixed point. In Static Structural, Elements, Particle Fluids and Surface Meshing, Shift-drag or middle-drag pans, the wheel zooms around the cursor, and **Fit** frames the current angle. Long parts can extend past the viewport after rotation. Use **Fit** to bring them back. Imported Mesh and Dynamics use an angle-independent fit.

This patch updates the viewer. All 0.8 physics kernels and case formats are unchanged.

## 0.8 · Particle fluids and surface meshing

[Spatial guide](docs/physics/SPATIAL.md) · [Test log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.8.txt) · [Spatial results](docs/reports/spatial-results.json)

Open **Particle Fluids → Dam break** and select **Run**. Pause to inspect density or save a restart. The fluid cases use metres and seconds. In **Surface Meshing**, open a triangle or quad OBJ in millimetres, set the target edge length and select **Remesh**. Check **Face quality** before exporting or sending a fresh, unloaded shell to **Elements**.

## 0.7 · Contact refinement and natural frequencies

[Contact and CalculiX checks](docs/reports/CHECKS-0.7.md) · [Workstream review](docs/reports/WORKSTREAMS.md) · [Verification log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.7.txt)

Adds graded contact meshes for the hard pin, natural frequencies with effective mass and the six-axis Bushing2 element.

## Earlier releases

These entries are summarized from the tests recorded in each log.

- **0.6** · Elastic hard contact, frictional sliding, independent load histories and constraints in stepped and transient cases. [Log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.6.txt)
- **0.5** · Stepped and transient Elements analyses, equations, rigid obstacles, remote loads, layered shells and sparse solves. [Log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.5.txt)
- **0.4** · The Elements library and enhanced Hex8I bricks. [Log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.4.txt)
- **0.3** · Shaft and flange parts, bearing loads, joints and Gmsh export. [Static mechanics](docs/physics/MECHANICS.md) · [Log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.3.txt)
- **0.2** · The connecting link and stress recovery. [Log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.2.txt)
- **Initial build** · Brick mechanics, imported meshes, heat, plasticity and transient studies. [Log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify.txt) · [Early benchmark](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/bench.txt)
