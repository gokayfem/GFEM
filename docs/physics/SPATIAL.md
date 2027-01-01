# Spatial tools in GFEM

Open [GFEM](https://gokayfem.github.io/GFEM/) for both tools. Fluids use SI units. Surface coordinates and Elements use millimetres. The tools run separately. A remeshed surface cannot serve as a fluid boundary.

## Run from the package directory

Use Node.js 22+ with the bundled WebAssembly module. Choose unused output names. Each command writes one file.

```text
node tools/cli/spatial-cli.cjs fluid dam 0.002 restart.json
node tools/cli/spatial-cli.cjs fluid restart.json 0.001 frame.csv
node tools/cli/spatial-cli.cjs fluid restart.json 0 frame.vtu
node tools/cli/spatial-cli.cjs surface saddle 7 mixed sheet.obj
node tools/cli/spatial-cli.cjs surface sheet.obj 7 tri shell.json
```

The CSV represents 0.003 s. The VTU samples the original restart at 0.002 s. The last command remeshes the OBJ again to create an Elements shell case. For native execution, follow [the Koffi setup](../development/NATIVE-ELEMENTS.md) and insert `--native` immediately after `tools/cli/spatial-cli.cjs`. Input files are limited to 32 MiB on the command line and 16 MiB in the browser.

## Particle Fluids

Choose **Dam break**, **Colliding sheets** or **Drop impact** (CLI names `dam`, `collision`, `drop`). Start with **Step**, then **Run**. The browser targets an absolute end time. The CLI advances by additional seconds with a ceiling of 100,000 substeps per invocation. Changing the method, resolution or material restarts the browser case. Use **Save case** before editing.

Blood builds neighbour lists, sums density with a 3D cubic spline, applies viscosity and gravity and advances the particles with adaptive steps. For spacing d, the support radius is 2d and each fluid particle has mass ρ₀d³. The presets use two layers of fixed wall samples around a closed box. Centres are clamped half a spacing inside the box and outward normal velocity is removed at contact.

| Method and attribution | What GFEM computes |
|---|---|
| WCSPH · Becker and Teschner (2007) | Weakly compressible flow with pressure ρ₀c²/7 × max(0, (ρ/ρ₀)⁷ − 1). Sound speed c affects stiffness and step size. |
| PBF · Macklin and Müller (2013) | Iterative position corrections for compression, followed by velocity reconstruction. |
| Simplified DFSPH · Bender and Koschier (2015) | Velocity corrections for compression rate and predicted density using fixed neighbour rows within a step. The rate pass skips particles with fewer than 20 neighbours. |

**Save case** includes the wall samples and time. **Open case** accepts this JSON. For a template, use `node tools/cli/spatial-cli.cjs fluid drop 0 drop.json`. Keep the exact field names.

- `x` and `v` are flat XYZ arrays in m and m/s. The first `fluid` particles move. The remainder must have zero velocity. `box` contains lower and upper XYZ triples in m.
- `spacing` ≥ 0.00001 m, `rho0` in kg/m³, `soundSpeed` in m/s, `nu` in m²/s and `gravity` in m/s² define the case. Keep positive density and sound speed even for projection methods.
- `scheme` is `WCSPH`, `PBF` or `DFSPH`. Supply `iterations` from 1 to 20 for the projection budget, `dt` as a positive maximum step up to 1 s and optional nonnegative `time` in s.
- Preset resolution ranges from 8 to 20 with d = 0.8 m / resolution. Limits are 12,000 moving particles, 30,000 total and a shared neighbour buffer of 100 entries per moving particle. Excessive compression can exhaust it.

CSV and VTU contain moving particles only. Only WCSPH reports pressure in Pa. Projection iterations do not guarantee incompressibility. Compare peak compression at finer spacing and smaller time steps before interpreting a run. Free surfaces have incomplete kernel support and the wall treatment can affect impact peaks.

## Surface Meshing

Choose `torus`, `saddle` or `flange`, **Open OBJ**, or use **Elements → Surface** to copy exterior geometry. The CLI also accepts JSON with `vertices` as XYZ triples and `faces` as zero-based index arrays. OBJ uses one-based or relative indices. Skipped geometry records, such as lines and points, are reported. Export preserves geometry only. Convert coordinates to mm before import.

Use consistently wound manifold triangles and convex quads. Open boundaries are allowed. Remove unused vertices and duplicate faces. Input limits are 30,000 vertices and 60,000 faces. Refinement must also fit 30,000 vertices. Increase the target edge length if refinement exceeds that budget.

Set a positive target length in mm, crease angle of 1–180° and 1–80 iterations (defaults 45° and 16 iterations). Blood relaxes tangent directions and lattice positions. JavaScript handles triangulation, refinement, edge contraction, flips, pairing, smoothing and projection onto the source.

| CLI mode | Result |
|---|---|
| `tri` | Sixfold directions guide a triangular mesh. |
| `mixed` | Fourfold directions guide triangle pairing. Unpaired triangles remain. |
| `quad` | A coarser mixed mesh is subdivided into quads. The edge target is approximate. |

**Preserve shape** is enabled by default in Surface Meshing. The initial mesh is checked against a sampled deviation limit of 5% of the target edge length. Enter a distance in mm to override it. If the mesh exceeds the limit, GFEM retains the source vertices, splits long edges and restricts flips and pairing to nearly coplanar triangles. This can produce more vertices and shorter edges, and preserves facets already present in the input. Use `preserveShape: true` in the JavaScript API to enable this behavior.

With **Preserve shape** off, set **Deviation limit (mm)** to retry with the edge target multiplied by 0.7 at each pass. GFEM tries up to five meshes and rejects the output if none meets the sampled limit. Leave the field blank for a single pass. The same option is available as `maxDeviation` in `surfaceRemesh`. With a 9 mm initial target and a 1 mm limit, the all-quad hub flange needed four passes. Sampled maximum deviation fell from 6.83 to 0.83 mm, with 2,814 vertices in the Node.js run. Edge generated 2,808 vertices and the same maximum deviation to five digits. The Windows DLL and WebAssembly comparisons use the same Node.js host. Geometry and pairing decisions can differ across JavaScript engines.

Inspect **Direction field** and **Face quality**. A score of 1 represents an ideal equilateral triangle or square. Compare area in mm² and sampled deviation in mm. Deviation samples vertices, edge midpoints and centroids on up to 8,192 triangles in each direction. It can miss larger errors. GFEM rejects changes in component count or Euler characteristic. Those checks can miss self-intersections and local feature loss.

**Send to Elements** opens a fresh shell model of up to 12,000 nodes and 10,000 elements. Save existing work first. Warped quads can become triangles even after all-quad remeshing. Verify normals and replace placeholder properties (E = 210,000 MPa, ν = 0.3, thickness = 1 mm). Add loads and supports. The transfer discards analysis data and does not regenerate a solid volume. CLI shell JSON uses the Elements schema. Use OBJ to remesh the output again.

To try a loaded shell, open the [saddle case](../../examples/saddle-loaded.json) under **Elements → Open mesh / case**. It uses a 2 mm sheet, a clamped left edge and a total 10 N downward load distributed on the right edge. Run `node tests/unit/test-surface-shell.js` to remesh from scratch and verify energy and force and moment balance. This example is independent of your edits.

## Upstream references and scope

- [SPlisHSPlasH at 043c373](https://github.com/InteractiveComputerGraphics/SPlisHSPlasH/tree/043c373094728d599f4b3999a043fe6520bae662/SPlisHSPlasH) by Jan Bender and contributors informed the [cubic kernel](https://github.com/InteractiveComputerGraphics/SPlisHSPlasH/blob/043c373094728d599f4b3999a043fe6520bae662/SPlisHSPlasH/SPHKernels.h) and [pressure methods](https://github.com/InteractiveComputerGraphics/SPlisHSPlasH/tree/043c373094728d599f4b3999a043fe6520bae662/SPlisHSPlasH/Pressure). GFEM omits PCISPH, IISPH, emitters, surface tension, multiple fluids and two-way rigid-body dynamics. See the [MIT license](https://github.com/InteractiveComputerGraphics/SPlisHSPlasH/blob/043c373094728d599f4b3999a043fe6520bae662/LICENSE) and [bundled notice](../../notices/SPlisHSPlasH.txt).
- [Instant Meshes at 7b31608](https://github.com/wjakob/instant-meshes/tree/7b3160864a2e1025af498c84cfed91cbfb613698) accompanies *Instant Field-Aligned Meshes* by Jakob, Tarini, Panozzo and Sorkine-Hornung (2015). GFEM draws on its [extrinsic field compatibility and position optimization](https://github.com/wjakob/instant-meshes/blob/7b3160864a2e1025af498c84cfed91cbfb613698/src/field.cpp). GFEM uses a single resolution for relaxation and its own extraction pipeline. It omits the multiresolution hierarchy, point-cloud input and interactive singularity editing. See the [full license including the enhancements clause](https://github.com/wjakob/instant-meshes/blob/7b3160864a2e1025af498c84cfed91cbfb613698/LICENSE.txt) and [bundled notice](../../notices/Instant-Meshes.txt).

## Reproduce the checks

Run `node tests/unit/test-spatial-cli.js` for file and restart checks. With Playwright and Edge installed, run `node tests/browser/ui-fluids.cjs` and `node tests/browser/ui-remesh.cjs`. See the [test log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.8.txt).

For a direct numerical comparison, run `node tools/validation/compare-cubic.cjs PATH_TO_SPLISHSPLASH PATH_TO_CLANG++` with the trusted pinned checkout. This builds and runs the original CubicKernel class in isolation with double precision and a one-axis vector adapter. Across 4,012 distances and radii, the maximum absolute differences for W times h³ and W′ times h⁴ were below 2.4 × 10⁻¹⁵. The comparison covers the kernel and its radial derivative only. Neither full upstream application was run.

In a copy of the package, run `node tools/validation/spatial-check.cjs` to replace [spatial measurements](../reports/spatial-results.json) with ten surface cases and nine fluid snapshots at 0.35 s. Add `--native` to compare native and WebAssembly results. Peak compression in this file is the spatial maximum at the final time. These fixtures establish neither upstream equivalence nor physical accuracy.
