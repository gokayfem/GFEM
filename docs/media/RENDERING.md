# Field display in GFEM

[Open the rotor demo](https://gokayfem.github.io/GFEM/#rotor) · [Open the standard workbench](https://gokayfem.github.io/GFEM/) · [Raw measurements](../audit/view-0.13.json)

## Choose the view

In **Project** or **Elements**, open **Display** in the viewport toolbar. Orbit by dragging, pan with Shift-drag and zoom with the wheel. **Fit** frames the current orientation. In Project, click a face to inspect its element, boundary group and available field value.

| Task | Settings |
| --- | --- |
| Orbit and playback | Start with **Native**. Choose **Fast** on a small GPU. Turn off Nodes and Mesh on dense parts. |
| Presentation or high-resolution image | Select **Fine**, hide Mesh, keep feature edges on and enable nodal isolines. Choose **Save PNG** to export the current field, legend, displacement magnification, axes and scale bar. |
| Read the quantitative field | Choose **True scale** or **Undeformed**. Turn off lighting, Mesh, feature edges and isolines. Clear any selection. Inspect the legend and probe the part. |
| Inspect stresses | Select **Peak von Mises** and turn on Mesh. Each cell shows one peak value. For contact in Elements, select the face peak or face average. |
| Look inside | Use **Peel** to hide complete solid cells. Interior faces can be probed. Boundary assignments remain restricted to real exterior faces. |

The automatic palette runs from violet through teal to yellow for magnitudes. Fluid pressure and axial force use a diverging palette with equal limits on either side of zero. **Classic spectrum** restores the previous colors. Lighting changes brightness. The legend always shows unlit colors. Feature edges follow open boundaries and changes of surface orientation exceeding 32° at the undeformed edge midpoint. They approximate creases and do not identify CAD features or evaluate stress.

**Native** uses the device pixel ratio up to 2. **Fine** targets two device pixels per CSS pixel per axis and increases curved-face subdivision up to eight segments per edge. Both cap the surface at eight million pixels and 4,096 pixels per axis. **Fast** targets one megapixel, at most one device pixel per CSS pixel and two segments per curved edge. The Display panel reports the actual render size. PNG dimensions follow the surface size. Changing visual tessellation leaves the finite element mesh unchanged.

Project playback follows saved timestamps or increments. Only recorded frames are shown. The speed selector changes wall-clock playback time. The modal phase animation in Elements illustrates a normalized shape with a two-second cycle. Solver settings and exported histories are unchanged.

## Read the rotor example

The [rotor mesh](../../examples/rotor.gfem.json) has 3,650 nodes and 1,661 curved Tet10 cells. The [Gmsh recipe](../../tools/cad/make-rotor.py) produces a raised hub, six lightening windows, six bolt holes and a central bore. The steel rotor is analyzed statically with a fixed central bore and a distributed force on one drive hole. The total force is (0, −600, 800) N. Spin, preload and pin contact are absent.

Peak nodal displacement is 0.051794 mm. The demo magnifies this motion by about 197× so it is visible on a 152 mm rotor. The color legend and probe retain physical units. The [numerical test](../../tests/unit/test-rotor.js) checks geometry, group membership, reactions, moment balance and external work. Sharp features require local refinement before interpreting peak stresses.

## How the shader works

The [renderer](../../web/ui/field-renderer.js) retains a reference grid for each active triangle or quadrilateral type and draws it once per facet using instancing. New frames upload local node coordinates and normalized values into a floating-point texture. Face codes are updated only when needed. Orbit updates the camera without uploading the mesh again. The CPU projects nodes for overlays and candidate facets for picking.

The [vertex shader](../../web/shaders/field.vert.glsl) evaluates the deformed surface and its two tangents at tessellation points. The [fragment shader](../../web/shaders/field.frag.glsl) interpolates nodal quantities with the reference shape functions for Tri3, Tri6, Quad4, Quad8 and Quad9. Curved geometry still has a finite tessellation. The reference coordinates are interpolated across each rendered triangle. Pixel derivatives give mesh lines and isolines a stable width. Internal tessellation diagonals stay hidden.

The shader interpolates the scalar shown in the legend. For displacement this is the nodal magnitude. Quadratic interpolation can overshoot nodal extrema. Colors saturate at the displayed limits. The Project probe reports the interpolated scalar before color clipping. Per-cell peaks, per-face pressures and boundary tags stay constant on their source patch. GPU math uses single precision and coordinates relative to the model center. Solver precision is unchanged.

WebGL context loss switches the finite element viewer to a software preview with approximate triangle colors and painter's ordering. Lighting and contour controls are disabled until the context returns. Use WebGL 2 for quantitative color checks. The Fluids, Surface Meshing, Print and Dynamics viewports rebuild their GPU resources and redraw the same scene when the context returns. The [particle guide](PARTICLE-RENDER.md) describes the separate shader, depth handling and limitations. Static Structural also reuses indexed meshes and filters its edges and color bands.

## Measured speed

Three paired runs compared 0.12 and 0.13 in headless Edge 159 on an NVIDIA RTX 3090 through ANGLE D3D11. Each run used a 900 × 600 viewport at device pixel ratio 1 with Mesh on, 12 warmup frames and 60 measured frames. The same synthetic displacement history and triangle counts drove both versions. Values below are medians across the three per-run medians. CPU time measures submission of the viewport update and overlays. Separate timer queries measure GPU draw commands. Neither measurement includes the physics solve.

| Model and operation | CPU 0.12 → 0.13 (ms) | GPU draw 0.12 → 0.13 (ms) | Bytes uploaded per frame 0.12 → 0.13 |
| --- | ---: | ---: | ---: |
| Curved Tet10 lug, orbit | 1.485 → 0.090 | 0.160 → 0.134 | 0 → 0 |
| Curved Tet10 lug, playback | 9.165 → 0.280 | 0.541 → 0.175 | 1,122,048 → 53,248 |
| Tet4 chamber, orbit | 0.695 → 0.085 | 0.164 → 0.106 | 0 → 0 |
| Tet4 chamber, playback | 2.850 → 0.205 | 0.261 → 0.155 | 207,360 → 28,672 |

On the lug, CPU submission was 32.7× faster and payload fell by 95.3%. The median of the three mean animation callback intervals improved from 9.86 to 6.94 ms. The chamber was already near the refresh interval. Its GPU timings varied markedly, including a baseline run faster than 0.13. Draw count on both fixtures fell from two to one. Mixed face types can require more draws. No display frame rate or solver speedup is implied.

## Reproduce the checks

Install Playwright and Edge or set PLAYWRIGHT_MODULE and BROWSER_CHANNEL for your installation. In PowerShell from the extracted source run the following commands with 0.12 alongside it.

```powershell
node scripts/build-web.js
$env:BENCH_GPU='1'
node tests/benchmarks/bench-view.cjs ../GFEM-0.12 . . ../GFEM-0.12 ../GFEM-0.12 .
node tests/browser/ui-field-basis.cjs
node tests/browser/ui-field-display.cjs
node tests/browser/ui-structural-render.cjs
node tests/browser/ui-fluid-gpu.cjs
node tests/browser/ui-rotor.cjs
```

[Raw measurements](../audit/view-0.13.json) include submission p95, animation callback spacing, upload size, triangle count, draw count, renderer identity and source hashes. GPU timings require the browser timer-query extension. The [pixel test](../../tests/browser/ui-field-basis.cjs) checked 21,424 samples across five face types. Unlit quantitative colors agreed with CPU basis evaluation within one 8-bit channel level. See also [browser regressions](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.13-browser.txt) and [solver regressions](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.13.txt).

## Next performance work

Profile first-load meshing, picking and peak GPU memory on larger mixed meshes. A future GPU compute path should start with a measured bottleneck such as repeated sparse matrix-vector products. Compare the result and residual with the existing Blood CPU solve and include data transfer and synchronization in the timings. That path is separate from these rendering shaders.
