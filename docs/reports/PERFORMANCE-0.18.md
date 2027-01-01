# GFEM Mechanical 0.18

[Open GFEM](https://gokayfem.github.io/GFEM/) · [Adaptive cantilever](https://gokayfem.github.io/GFEM/#adaptive) · [Live rotor](https://gokayfem.github.io/GFEM/#media)

## Mechanics

Select **Project → Setup → Part solver** on a supported structural part. **Auto** retains the direct solver. Multigrid and Schwarz are opt-in because setup cost and convergence depend on geometry, mesh quality, loading and material contrast. The same choices appear in Elements. In Project, changing a part affects the studies that share it.

- **Multigrid** aggregates connected nodes and constructs coarse stiffness matrices. A symmetric V-cycle smooths high-frequency residuals and corrects slowly varying components.
- **Schwarz** decomposes the system into overlapping blocks. A coarse problem transfers information between blocks. It runs in one process. Distributed-memory and multi-node solves remain open work.
- **Adaptive refinement** splits selected edges across every incident tetrahedron. In Results, choose a ranking and marked fraction, then **Preview → Apply to copy → Run study**. Large previews use a cancellable worker. The original study remains available for comparison. Save the project to keep demo edits.

Blood runs assembly kernels, the iterative search, the preconditioner application and the true residual check. JavaScript constructs the hierarchy or subdomains and transfers the packed data once per solve. JavaScript also manages refinement, the interface and workers. The WebAssembly build is included. The Windows DLL must be [built locally](../GUIDE.md#verify-and-rebuild).

Iterative solvers require supported linear Tet4 or fully integrated Hex8 solids. Refinement is narrower. Start with a conforming isotropic Tet4 mesh, Cartesian face-group restraints and supported uniform loads. The jump in element von Mises stress ranks faces. It cannot detect every change in the stress tensor or certify convergence. Compare displacements, energy and reactions over successive meshes, particularly near singularities. [Solver details](../physics/PCG.md) · [Refinement restrictions](../physics/CONVERGENCE.md)

## Rendering

- Saved structural frames reuse the reference mesh and smoothing data. Curved patches retain their interpolation weights and element-local values. Up to 300,000 expanded surface vertices can use the finite-element motion stream. Unsupported or larger surfaces retain the original representation.
- Media allows one outstanding GPU preview when WebGL fences are available. It polls with zero timeout and replaces obsolete views with the latest pose. This does not drop solver steps or frames from an export.
- **Steady edges in motion** uses depth to project a previous camera view onto the same physical sample. It limits history to matching depths and current neighborhood colors. It requires **Smooth edges** and a moving camera. Changes of sample, geometry, load or view settings invalidate history. High-rate result playback, animated cuts, diagnostic fields, custom expressions, Economy, images above 1.6 million internal pixels and exports use spatial rendering alone. Version 1 shot files without a temporal setting keep their original behavior.
- At 16,384 triangles and above, the color pass can skip offscreen or clipped clusters. It falls back to a full draw for scattered visibility or limited savings. Shadows and section caps keep complete geometry. Moving streams bypass cluster rejection.
- Photo groups up to four triangles in a tree leaf when its area-weighted cost favors grouping. It retains sharp-edge and material indexing.

## Measurements

Results below are specific to the test fixtures and this machine. They are not universal speed or image-quality guarantees.

| Test | Result |
| --- | --- |
| Moving Hex20 playback | 21 frames matched the expanded path pixel for pixel. Vertex uploads fell by 33.7%, including setup and changes of shading mode. |
| Partial view of 17,220 triangles | 51,660 → 23,040 submitted color vertices. Eight views matched with culling disabled, including the shadow and cap checks. |
| Thin strips, 12 slope and width combinations | Mean coverage error fell by 3.8% and mean frame-to-frame error by 10.6% against a subpixel area reference. Coverage worsened in four cases and change error in one. This test uses slow vertical pans. |
| Rotor Photo hierarchy | Tree storage fell from 5,529,568 to 3,430,624 bytes. Mesh data stayed at 9,676,800 bytes. CPU ray triangle tests rose from 18,442 to 27,098. All 16,384 nearest-hit depths matched. |
| Tet4 cantilever | The first default refinement changed 192 cells to 246. Separate load tests checked analytic resultant, moment and reaction balance over three refinements. |

## Solver throughput under rendering load

Edge 159.0.4402.78 on Windows x64, RTX 3090. Values are median milliseconds for the same solved rotor. All 36 measured outputs matched.

| Image size | Solve alone, worker / wall | With preview, worker / wall | With export, worker / wall |
| --- | --- | --- | --- |
| 640 × 360 | 193.60 / 202.40 | 190.85 / 199.30 | 190.80 / 202.60 |
| 1280 × 720 | 194.75 / 204.90 | 190.75 / 201.45 | 192.95 / 205.90 |

Differences of a few milliseconds can reflect ordinary run-to-run variation. The CPU, GPU and memory remain shared resources. Software rendering, higher resolution and heavier scenes can slow the solver.

The benchmark runs a warm Project worker with a fresh rotor solve each time. Preview rotates the shaded part with shadows, temporal reconstruction and a single GPU fence. Export runs the PNG sequence encoder. Each resolution uses all six trial orderings after warm-up. Every concurrent run checks overlap and every result is compared with the complete baseline. Worker elapsed time includes scheduling delays. Wall time also includes message transfer and delivery. These measurements exercise the rendering and encoding code directly, bypassing navigation locks. They do not measure CPU utilization or physical display latency.

## Structural solver timings

The beam has 256 Hex8 elements and 1,200 free degrees of freedom. Times are medians of five complete solves after two warm-ups, including assembly, setup and stress recovery.

| Method | Iterations | WebAssembly ms | Windows DLL ms |
| --- | ---: | ---: | ---: |
| Sparse direct | — | 20.80 | 16.44 |
| Jacobi PCG | 89 | 16.68 | 14.72 |
| Multigrid PCG | 43 | 25.07 | 23.21 |
| Schwarz PCG | 101 | 35.84 | 31.11 |

All three iterative solves reached a verified relative residual below 1 × 10⁻¹⁰. Multigrid took fewer iterations. Jacobi was fastest on this beam.

## Reproduction

Use Node, Edge and Playwright. Set PLAYWRIGHT_MODULE if Playwright is outside the project. Set KOFFI_MODULE to include the native DLL in Node tests. Run timings sequentially.

```sh
node scripts/build-web.js
node scripts/verify.js
node tests/unit/test-multilevel.js --bench
node tests/browser/ui-refinement.cjs
node tests/browser/ui-media-queue.cjs
node tests/browser/ui-media-context.cjs
node tests/browser/ui-motion-stream.cjs
node tests/browser/ui-temporal.cjs
node tests/browser/ui-edge-quality.cjs
node tests/browser/ui-visibility.cjs
node tests/browser/ui-bvh-memory.cjs
node tests/benchmarks/ui-solve-throughput.cjs dist/GFEM.html
node tests/benchmarks/ui-solve-throughput.cjs dist/GFEM.html --hd
```

[Browser checks](logs/verify-0.18-browser.txt) · [Performance logs](logs/bench-0.18.txt) · [Solver checks](logs/verify-0.18.txt) · [Blood tests](logs/verify-blood-0.18.txt) · [Prior trial and reference repositories](PERFORMANCE-TRIAL.md)
