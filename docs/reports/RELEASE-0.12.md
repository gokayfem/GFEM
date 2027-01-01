# GFEM Mechanical 0.12

[Open GFEM](https://gokayfem.github.io/GFEM/) · [Source and build notes](../../README.md) · [Project workflow](../workbench/PROJECT.md) · [Windows and WebAssembly tests](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.12.txt) · [Edge tests](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.12-browser.txt)

Open **Project** in the standalone HTML. Pick an example from the toolbar, click **Add example**, then **Run study**. To inspect an earlier state, drag the frame slider or click a point on the plot. The blue marker follows the nearest saved field frame. Hover shows numerical curve samples, which can be more frequent than frames. Use **True scale** for physical motion. Mode shapes have arbitrary amplitude.

The 28 built-in examples span 15 study types. The older tab-specific solvers have their own limits. **Study guide** lists 38 workflows and what each still lacks. Save a project file before changing GFEM versions. Browser storage depends on the HTML file location.

## What to try

| Choose in Project | What to look for | Files |
| --- | --- | --- |
| Hex8I · dynamic inertia | Choose Mode 6. Switch inertia in Setup to see how retaining internal coordinates affects both frequency and shape. | [Input](../../examples/modes-enhanced.gfem.json) · [Method](../physics/MODAL-MASS.md) · [CalculiX results](DYNAMIC-CHECK.md) |
| Harmonic frequency sweep | A cantilever driven by an in-phase tip force. Compare amplitude and phase. The first view shows the sampled peak at the probe. Increase mode count and refine the frequency grid. | [Input](../../examples/harmonic.gfem.json) · [Method](../physics/HARMONIC.md) |
| Arc-length continuation | Follow the two turning points of a guided arch under a proportional dead load. The first peak factor is about 0.773. The horizontal axis uses displacement projected onto the unit load direction. | [Input](../../examples/arc.gfem.json) · [Method](../physics/ARC.md) |
| 3D solid limit path | Impose a common downward actuator motion on the arch. Compare the load slope and the two points where the slope vanishes. This imposes a different crown constraint from the arc-length run. | [Input](../../examples/solidPath.gfem.json) · [Method](../physics/SOLID-PATH.md) |
| Solid eigenbuckling and Quadratic solid column | Select a mode and multiply the reference load by its factor. Compare linear and quadratic brick bending. | [Hex8](../../examples/buckling.gfem.json) · [Hex20](../../examples/buckling-quadratic.gfem.json) · [Method](../physics/SOLID-BUCKLING.md) |
| Cyclic solid plasticity | Edit actuator nodes and travel reversals. Plot reaction against travel, then inspect stored and dissipated work. In Elements, adjust isotropic and kinematic hardening. | [Input](../../examples/cyclic.gfem.json) · [Method](../physics/CYCLIC-SOLID.md) |
| Three-body impact or Impact · dissimilar materials | Choose master and slave groups, penalty and friction per pair. Inspect pair forces, penetration and conservation. Set a pause step to save a checkpoint. | [Three bodies](../../examples/impact-multi.gfem.json) · [Different materials](../../examples/impact-mixed.gfem.json) · [Method](../physics/IMPACT-MULTI.md) |
| Loaded bore · editable radius | In **Setup → Remesh…**, enable the geometry change and edit the radius. Check the new volume, areas and support counts before applying. Solve and compare the load and moment. | [Input](../../examples/bore.gfem.json) · [Transfer rules](../workbench/PROJECT-REMESH.md) · [STEP plate import](../workbench/STEP-BORE.md) |
| Measured face pressure | Paste signed nodal readings for a complete named group. The map adds to the active case at solve time. A captured load case excludes it. The SI export includes equivalent nodal forces. | [Input](../../examples/pressure-map.gfem.json) · [Map](../workbench/PRESSURE-MAP.md) · [Mixed SI conversion](../physics/MIXED-SI.md) |
| Nonmatching thermal interface | Transfer heat across a planar seam meshed differently on each side. The example gives 5 W and a 50 K temperature jump. There is no mechanical bond across this seam. | [Input](../../examples/thermal-nonmatching.gfem.json) · [Method](../physics/THERMAL-STUDY.md) |
| Moving 3D fluid and solid | Inspect pressure in the fluid, motion of the lid and interface work. **Setup → Chamber mesh…** adds a separate benchmark part with a different resolution. | [Input](../../examples/moving.gfem.json) · [Method](../physics/MOVING-FLUID.md) · [Refinement](MOVING-CHECK.md) |

For eligible solids, **Setup → Rotate / move copy…** transforms the active mesh, forces, restraints and moment origin together. It makes an independent part. Other studies and the geometry recipe stay with the source. [Scope and verification](../workbench/TRANSFORM.md)

## Reproduce and export

The commands below use Node in the extracted source directory. Use fresh output paths.

```sh
node tools/cli/gfem-run.js examples/arc.gfem.json 2 arch-result.json
node tools/cli/gfem-stream.js examples/cyclic.gfem.json 2 coupon.ndjson
node tools/cli/gfem-series.js examples/moving.gfem.json 2 chamber-frames
```

[NDJSON](../development/STREAM.md) records every emitted field frame. [VTU and PVD](../development/SERIES.md) support selected timed solid studies. Open chamber-frames/study.pvd in ParaView and warp by displacement_mm. The XML and timestamps were checked. The ParaView application itself was not tested. Export streams records as the study generates them. The solver still retains its normal histories.

## What the checks establish

- **Modal inertia.** On four matching affine brick meshes, 36 frequency and nodal shape comparisons against CalculiX 2.24 agreed by mode rank. Maximum relative frequency difference was 4.04 × 10⁻⁷. The default nodal formulation retains the 14.12% sixth-frequency discrepancy on one thin mesh. The optional dynamic formulation is available in sparse modes and harmonic response. Distorted or mixed meshes are outside its scope.
- **Buckling.** At zero Poisson ratio, 16 linear bricks overestimated the clamped-free Euler load by 27.68%. Six quadratic bricks gave a value 0.26% below it. This is a slender-column check. Eigenbuckling is a linearized estimate. Arc length uses a dense system limited to 128 nodes and 256 cells.
- **Moving fluid.** The [guided wave](../physics/MOVING-FLUID.md) approached its analytical linear solution. The flexible chamber remains **spatially unconverged**. Refining all directions from 2,304 to 7,776 cells raised peak interface motion by 14.10% and lowered time-mean pressure by 28.80%. Small energy drift coexists with large mesh sensitivity. Fluid and solid are tied at shared nodes. There is no interface slip or separation, viscosity, shock handling or cavitation.
- **Implementation.** The new Blood [moving mesh force kernel](../../native/coupled.blood) and [combined-hardening material kernel](../../native/plastic.blood) run in WebAssembly and the Windows DLL. JavaScript implements the study drivers and some formulations. The desktop STEP tools need Python, Gmsh and Node. The binaries are unsigned. The current release has a [license](../../LICENSE) for the original GFEM code.

## Next acceptance tests in priority order

1. Refine the chamber in time on the two finest meshes and independently through the lid thickness. Compare pressure and interface motion against a separate bending and fluid model. Establish convergence before relying on the lid result.
2. Detect swept contact including edges. Test glancing, rebounding and simultaneous impacts against independent trajectories as both mesh and time step change. Current pairs require declared surfaces and use ordered friction impulses.
3. Transfer named assignments through general STEP topology changes. Require an explicit match or rejection for every affected face and body. Current geometry edits are restricted to verified plate and pipe recipes.
4. Test cyclic and thermal material histories against measured coupons. Current cyclic solids use small strain and linear hardening. Finite-strain plasticity, fatigue and fracture remain open.
5. Extend stability analysis to sparse indefinite systems, imperfections and shell bifurcations. Compare equilibrium paths and branch selection against an independent solver.
6. Profile larger irregular assemblies, then address preconditioning, peak memory and parallel execution. GPU and distributed physics, coupled SPH and general-purpose PDE solvers remain open.
