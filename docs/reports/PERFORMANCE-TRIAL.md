# GFEM 0.17 performance trial

[Try the rotor](https://gokayfem.github.io/GFEM/#media) · [Measurements](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/trial-benchmarks.txt) · [Regression log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/trial-regressions.txt)

The trial changes Media rendering only. GFEM 0.17, the Blood solver binaries, shaders, worker stepping, project formats and export resolutions are unchanged. The changes are original implementations informed by a review of selected [SamG-Coder](https://github.com/SamG-Coder) repositories.

## What the tests found

On Windows Edge with an RTX 3090, the largest reproducible saving came from sending only temperature values when the mesh stayed fixed. All byte counts refer to renderer buffer uploads. They exclude driver overhead and do not measure solver throughput.

| Scenario | GFEM 0.17 | Trial | Limits |
|---|---:|---:|---|
| Temperature history, 13,008 surface vertices, one update after initialization | 416,256 bytes | 52,032 bytes | Geometry and normals stay resident. |
| Same history, seven draws including initialization | 3,225,984 bytes | 1,092,672 bytes | Includes the extra initial scalar buffer. |
| Rotor, 60 fixed-camera frames with a changing field reveal | 60 shadow passes | 1 pass | Rotation and actual deformation invalidate the map. |
| Rotor, 60 frames of rotation | 60 shadow passes | 60 passes | Light direction is relative to the camera. |
| Export the same rotor after a Photo preview | 168 ms CPU geometry preparation | Preparation skipped | The tracer still uploads data and renders the image. |

- [SmartCore](https://github.com/SamG-Coder/SmartCore/blob/9b09130a8c4721a05e6210a60b6266dd32ed0e66/src/SmartBuildings/BuildingRenderer.cs#L170-L229) retains unchanged GPU ranges. GFEM already does related work in the engineering viewport. The trial extends this idea to Media temperature playback on stationary linear triangular or quadrilateral skins with up to 300,000 displayed vertices. Other fields and moving geometry use the previous path. The packed temperature data expand to full triangles only when a caller needs them. The larger test solved a 5,005-node model with 15 saved samples. Seven pixel checks, mesh bytes, Photo data and GLB output agreed with the original interleaved representation.
- [Clearwater](https://github.com/SamG-Coder/clearwater/blob/3bfdafc15ccc47ab664b67d14ebabb4e04ba8a07/app.js#L495-L504) updates lighting and the visible sky separately. GFEM reuses its shadow map only when the depth inputs agree. It redraws for changes in rotation, geometry, displacement, active section, light or program. All 22 rotor pixel comparisons matched. Warm, fixed-camera batch time averaged per draw was 0.300 ms for the original and 0.271 ms for the trial at the median of nine runs. This includes one synchronous read per batch. Small timing differences vary with GPU load.
- [BakedVoxelLighting](https://github.com/SamG-Coder/BakedVoxelLighting/blob/22f3dc468c951707ef46e07113758336e98257d5/src/lighting.js#L165-L177) keys cached work by geometry. GFEM retains one CPU triangle hierarchy up to 36 MiB per open Media session. The selected sample, field-bearing geometry, shape, proportional load, smoothing and coordinate normalization must agree. The two rotor PNGs were byte-identical.
- [WaterCuda](https://github.com/SamG-Coder/WaterCuda/blob/041c5b5b4c1c428e479980605aac6a51b228c64b/src/app.js#L68-L71) adapts resolution using render time. GFEM samples a nonblocking WebGL timer when supported, with smoothed CPU paint time as a fallback. Low solver update frequency alone no longer reduces the resolution. Timing and pressure tests use controlled inputs alongside an Edge smoke test. CPU timing cannot detect every GPU bottleneck.

## What is still missing

| Priority | Work | Acceptance test |
|---|---|---|
| 1 | Generalize GPU-resident fields to moving structural meshes and curved elements. Store reference coordinates, patch bases and connectivity once. Stream nodal displacements and preserve separate cell values at discontinuities. | Match the existing skin, scalar peaks, cut silhouettes and exported frames. Measure upload bytes, memory and 95th-percentile frame time through a complete transient. |
| 2 | [WaterCuda](https://github.com/SamG-Coder/WaterCuda/blob/041c5b5b4c1c428e479980605aac6a51b228c64b/src/engine.js#L50-L71) limits GPU submissions in flight. GFEM bounds worker transfers, but still needs a GPU queue limit for saturated devices and end-to-end measurements. | Compare solve-only and live rendering on identical cases. Record solver completion, worker CPU, presentation latency and numerical equality. Skip previews without skipping simulation steps. |
| 3 | [Solstice](https://github.com/SamG-Coder/solstice/blob/7f12a9e7e22088c67099092ba39b46b3bca509d1/crates/solstice-render/shaders/post/taa.wgsl#L94-L186) uses motion and validated history for temporal antialiasing. Add it first to cosmetic lighting, keeping unlit fields and picking independent. | Test thin members, moving cuts, newly visible geometry and rapid field changes. Reject history on invalid surfaces and verify zero ghost data. |
| 4 | [Meshlet](https://github.com/SamG-Coder/Meshlet/blob/e54000326de229f4b89c51572c2eed431eb60a45/src/terrain-meshlets.js#L13-L30) bounds groups of triangles. Test visibility rejection for large assemblies using conservative bounds across deformation. | Preserve shadow casters, section parity and all visible cells. Measure close-ups and whole-model views separately. |
| 5 | Compare the current one-triangle hierarchy leaves with [ThreeRT's multi-axis splitting and variable leaf size](https://github.com/SamG-Coder/ThreeRT/blob/2f47e9a14daa509bac039a3a0588b346e9bf88df/renderer/src/bvh.rs#L142-L226). | Test build time, traversal cost and memory separately. Keep crease indices valid and check intersections against brute force. |

A future WebGPU particle path could keep compute and rendering on one device. It would need a numerical comparison against the existing double-precision solver before becoming an engineering option.

Separate engineering gaps in the [study catalog](../../web/assets/tasks.json) include multigrid preconditioning, distributed solves, stress-driven refinement, general implicit deformable contact, finite-strain plasticity and persistent CAD face identities. The topology example still uses a fixed plate. Its extrusion and the screen-space liquid surface are illustrations.

## Repeating the checks

Use Node, Edge and Playwright. Set PLAYWRIGHT_MODULE if Playwright is installed outside the project. Place the original extracted GFEM-0.17 directory alongside the trial folder or change the reference paths.

```sh
node scripts/build-web.js
node tests/benchmarks/ui-perf-fields.cjs dist/GFEM.html
node tests/benchmarks/ui-perf-fields.cjs dist/GFEM.html --large
node tests/benchmarks/ui-perf-shadow.cjs dist/GFEM.html ../GFEM-0.17/web/media-render.js
node tests/benchmarks/ui-perf-trace.cjs dist/GFEM.html ../GFEM-0.17/GFEM.html
node tests/benchmarks/ui-perf-adapt.cjs
```

Keep trials sequential when comparing timing, as in [three-runtime-benchmarks](https://github.com/SamG-Coder/three-runtime-benchmarks). Run the original Media regression suites after changing render paths. The original version's [verification logs](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.17-browser.txt) document the baseline only. Trial results are recorded in the two logs linked above.
