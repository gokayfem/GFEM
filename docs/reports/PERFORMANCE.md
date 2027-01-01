# Performance and verification in GFEM Mechanical 0.14

## Try a second load

1. Open [the six-spoke rotor](https://gokayfem.github.io/GFEM/#rotor). It runs a 1,661-element quadratic tetrahedral model and displays the displacement magnitude. Choose **True scale** to see the physical displacement.
2. Select **Setup → Edit load values…**. Double both nonzero components of the drive force, then choose **Apply changes → Run study**. The peak translation should rise from 0.05179 mm to 0.10359 mm.
3. Open **Run time** in Results. An eligible second run shows **reused linear system**. Compare the applied forces and moments with support reactions. Undo restores the inputs. Run again to recompute invalidated results.

The editor applies changes to the part defaults or to the named case selected in **Loads and supports**. Studies using that input share the change. Use **Capture load case** first if the original loads should stay available. A nodal force acts once on every selected node. A distributed force is the total for the chosen boundary. Pressure and traction use MPa. Editing a remote force leaves the application point and moment intact.

## What changes between runs

Each solver session can keep one linear 3D solid system. With matching inputs except for loads, it reintegrates the applied loads, solves the system and recovers stresses, support reactions and strain energy again. Matching uses a private input copy. Changing geometry, connectivity, material properties, supports, gravity or solver settings rebuilds the system. Modal, transient, stepped, contact, obstacle, multiplier and explicit equation models bypass this reuse path. An error clears the retained system.

Project releases the idle worker after two minutes. Elements retains its session for up to one idle minute. Systems estimated above 16 million matrix entries are ineligible for retention. This limit covers selected matrix arrays only. Process memory also includes the mesh, graph, solver scratch, Wasm linear memory, undo history and displayed results. The [batch command](../development/BATCH.md) can run compatible studies together.

| Area | Changes |
| --- | --- |
| Project and Elements | Immutable Project snapshots share unchanged mesh data. Only the active study and its dependencies go to the Project worker. Large rectangular result tables transfer as binary64 buffers and expand into ordinary arrays on demand, including for complete JSON export. |
| Display and startup | Examples and material records load on first use. Solver worker scripts exclude example meshes. Field playback reuses coordinate storage and modal vectors. Reusing a displayed mesh preserves surface buffers and feature edges during load edits. |
| Meshing | Faster Gmsh parsing, structured grid construction, boundary indexing, face quadrature and surface topology, smoothing and extraction. |
| Structural analysis | Sparse symbolic assembly, panel updates in the Blood Cholesky factorization, Cartesian scatter, batched modal solves and reduced scratch work during stress recovery. |
| Time stepping | Reused work arrays in transient mechanics, moving-fluid and contact steps, streamlined thermal assembly, and occupied-cell indexing for SPH with hash fallback. |

CPU kernels still calculate the physics. WebGL 2 draws the fields and particles. The browser uses Wasm compiled from Blood, JavaScript study drivers and GLSL. Windows batch runs can use the native Blood library through Koffi. The changes preserve the existing mesh budgets, precision and constitutive laws. 

## Matched benchmarks

Windows x64 · AMD Ryzen 7 5800X 8-Core Processor · Node v24.15.0 · Edge 159.0.4402.78. Values are medians in milliseconds. The last column divides the 0.13 median by the 0.14 median. A value below 1 indicates a slowdown.

| Workload | 0.13 ms | 0.14 ms | Ratio |
| --- | ---: | ---: | ---: |
| Edge · open rotor to first result | 1520.30 | 972.45 | 1.56× |
| Edge · rerun same rotor | 493.35 | 39.20 | 12.59× |
| Edge · switch to Setup | 19.95 | 2.30 | 8.67× |
| Edge · switch to Results | 16.05 | 2.15 | 7.47× |
| Wasm · rotor with a fresh system | 388.97 | 238.41 | 1.63× |
| Wasm · rotor with changed force | 381.31 | 20.42 | 18.67× |
| Wasm · enhanced brick modes | 222.75 | 178.64 | 1.25× |
| DLL · rotor with a fresh system | 336.51 | 188.44 | 1.79× |
| DLL · rotor with changed force | 330.01 | 19.66 | 16.79× |
| DLL · enhanced brick modes | 216.54 | 172.05 | 1.26× |
| Generate 9,600 bricks | 5.31 | 1.67 | 3.19× |
| Build volume topology | 66.86 | 18.11 | 3.69× |
| Import Gmsh grid | 136.37 | 57.96 | 2.35× |
| Remesh 7,200 input triangles | 213.04 | 148.67 | 1.43× |
| Moving fluid and solid | 12.45 | 10.56 | 1.18× |
| Mixed impact | 24.61 | 10.98 | 2.24× |
| Thermal · 600 steps | 8.51 | 4.97 | 1.71× |
| PBF dam · 10 steps | 83.22 | 51.67 | 1.61× |
| Viewer submission · chamber orbit | 0.090 | 0.090 | 1.00× |
| Viewer submission · chamber timeline | 0.200 | 0.205 | 0.98× |
| Viewer submission · lug orbit | 0.090 | 0.090 | 1.00× |
| Viewer submission · lug timeline | 0.275 | 0.230 | 1.20× |

### How to read the measurements

- [Browser workflow](../audit/ui-flow-0.14.json) uses 6 alternating pairs of fresh headless browser contexts. Time starts at navigation or a click and ends after the computed status and synchronous layout. The rerun keeps the force unchanged. Subsequent paint and GPU completion fall outside the interval.
- [Project analysis](../audit/analysis-0.14.json) and [meshing](../audit/mesh-0.14.json) use nine measured pairs after three warmups, alternating which version runs first. Fresh means a new system with a warm runtime. Only the changing-force analysis exercises structural reuse. Complete Project outputs match exactly within each backend. Mesh checks include ordered connectivity, boundary ownership and shape samples.
- [Simulation runs](../audit/dynamics-0.14.json) use seven measured pairs after two warmups. The maximum scaled difference over the returned numbers is 0. The particle comparison covers the final snapshot. All these tests compare outputs outside the timed interval.
- [Field display](../audit/view-0.14.json) measures CPU frame submission over 60 orbit and 60 synthetic timeline frames after 12 warmups on ANGLE (NVIDIA, NVIDIA GeForce RTX 3090 (0x00002204) Direct3D11 vs_5_0 ps_5_0, D3D11). Such short times vary with scheduling. The log includes 95th percentiles and bytes uploaded. Display refresh and GPU completion can limit actual frame rates.
- [Memory](../audit/memory-0.14.json) uses the same Wasm runtime, discards each solution and forces garbage collection. For the rotor, the Project runner retained 26.39 MiB of extra ArrayBuffers after 40 changes and 26.39 MiB after 80. After clearing, that difference was 0 bytes. Process memory can stay elevated after clearing. This check excludes browser undo and results.

## Verification boundaries

The [regression log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.14.txt), [Blood VM log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-blood-0.14.txt) and [Edge log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.14-browser.txt) cover this build. Differential checks of malformed kernel inputs found two cases in which multiple errors changed the first reported code. Both inputs remain invalid. The Wasm bridge rejects reentry into the same export and discards an instance after a trap.

We reran four checks against CalculiX 2.24 on matching cantilever meshes. They do not establish accuracy for general parts or transient loads.

- [Sparse modes](../audit/ccx-sparse-0.14.json) and [dynamic mass](../audit/ccx-dynamic-0.14.json) gave maximum relative frequency differences of 3.94 × 10⁻⁷ for Hex8 across 48 modes and 4.04 × 10⁻⁷ for Hex8I dynamic mass across 36 modes. The dynamic-mass check compares eigenpairs.
- **Hex8I nodal mass remains problematic on slender meshes.** On the 64 × 1 × 1 beam the largest frequency difference by rank was 14.12%, with poor shape agreement. Examine the [dense results](../audit/ccx-modes-0.14.json) as well. Use dynamic inertia where supported and refine in all directions.
- [Pure bending](../audit/ccx-bending-0.14.json) matched CalculiX within 6.54 × 10⁻⁹ mm. Both standard Hex8 solutions were much too stiff on the coarsest mesh. GFEM’s tip displacement was about 44% below the analytical result there.

## Reproduce

Extract 0.13 and 0.14 into sibling directories. Run these commands from 0.14, replacing the baseline path if necessary. Supply Playwright with Edge for the last two comparisons. Set KOFFI_MODULE to a Koffi installation to include the Windows DLL. Use PLAYWRIGHT_MODULE if Playwright is installed outside the module search path.

~~~sh
node tests/benchmarks/bench-analysis.cjs ../GFEM-0.13
node tests/benchmarks/bench-dynamics.cjs ../GFEM-0.13
node tests/benchmarks/bench-mesh.cjs ../GFEM-0.13
node --expose-gc tests/benchmarks/bench-memory.cjs
node tests/benchmarks/bench-ui-flow.cjs ../GFEM-0.13
node tests/benchmarks/bench-view.cjs ../GFEM-0.13 .
~~~

Run on a quiet machine and repeat to estimate run-to-run variation. For local regression tests run `node scripts/verify.js`. For the browser, use the named suites in the Edge log. The comparative scripts accept a baseline directory and write JSON to standard output.
