# GFEM Media

[Try the live rotor](https://gokayfem.github.io/GFEM/#media) or open a model, choose a result and select **Media** from the top bar. This page opens in the workspace. Back returns to the module. The demonstration uses a temporary project with autosave off.

To reproduce the two 4K rotor stills, open the live demo and pause playback. In **Motion → Load JSON**, choose [Copper](../../examples/shots/Copper.json) or [Field enamel](../../examples/shots/Enamel.json) from the extracted build. In **Photo**, choose **Trace PNG**. These recipes use the demo’s deformed display and its default displacement field. They show the part at the original load with deformation magnified approximately 196.6 times.

## Three live workflows

| Workflow | What to do | What runs |
|---|---|---|
| Linear static loading | In the rotor demo, pause and turn off **Cycle from zero**. Drag **Load** under Motion. | The GPU scales an eligible, already solved displacement field and displays the new peak. The color range stays fixed between zero and twice the original maximum. |
| Particle Fluids | Choose a case, then select **Media → Run fluids live**. Toggle **Liquid surface** under Surface. Stop to scrub or export recent samples. | A separate Blood worker starts from a copy of the engineering case. Slow previews can omit intermediate samples. The source case stays unchanged. |
| Topology | Choose **Source → Optimize plate**. Select 25–70% material and an angle from −60° to 60°. | A worker re-solves a fixed 80 × 32 plane-stress cantilever at each update. All 49 states are available for playback. The displayed extrusion illustrates the density threshold. |

Load scaling is available for selected linear isotropic solids with zero prescribed displacement, supported mechanical loads and a single direct solve. The slider scales those loads together. **Shape** scales the visual deformation independently. **Cycle shape** animates that illustration. It does not simulate inertia.

Other studies supply their current field, saved solver states or chart data. See [all 11 module adapters](MEDIA-SOURCES.md). Set project units and field selection before opening Media. The clip samples saved histories by index and prints the source time when available.

## Compose a shot

- **Surface** sets materials, palette, isolines, exposure, shadows, floor, section plane and caption. Select **Unlit data** to inspect the color scale without lighting. Depth and matte passes omit captions. Hatched section caps carry no interior scalar values. Open surfaces cannot be capped.
- **Motion** sets the camera and timeline. Drag to orbit, Shift-drag to pan and scroll to zoom. Choose the A to B path, then Edit A and Edit B to compose endpoints. Save a JSON file to reuse the shot on another source. Project data, local images and the ambient bake are separate from the settings.
- **GLSL** provides a bounded color expression editor and photo textures. Choose Rock boulder or load an albedo image and an OpenGL normal map. Raise Field mix to blend data over the material. Use JPEG, PNG or WebP up to 4096 pixels per side and 16 MiB each.
- **Photo** traces an uncut triangle surface. Start with Polished metal or Field enamel, then Preview. **Trace PNG** uses the selected full output size. Camera movement, playback and the top **Export** button use the interactive renderer.
- **Source** selects the active simulation or the topology study. Reopen Media after changing the original model.

## Choosing a renderer

The interactive WebGL 2 renderer combines displacement, section geometry and scalar colors with studio or GGX lighting. PBR supports a procedural HDR sky, a photographed workshop, one warm sun, soft shadow filtering, haze, screen-space occlusion, filmic tone mapping, bloom and optional automatic exposure. Snow uses wrapped diffuse lighting, rim transmission and procedural glitter. The liquid surface estimates normals and thickness from visible particles. Both effects are visual approximations. Coarse particles can still show scalloped outlines.

For static uncut triangle skins, **Bake ambient light** estimates sky visibility and one diffuse bounce from a 48³ voxel grid. The bake can use up to 300,000 vertices. Changing the shape, section, load or field palette clears it. It does not reproduce full light transport.

The Photo renderer uses a triangle hierarchy, stochastic light transport, a ground plane, a perspective lens, finite aperture, rounded shading normals and optional edge-aware denoising. It accepts up to 200,000 triangles, 8 to 128 samples and four surface interactions. It requires WebGL 2 floating-point color buffers. Exposure is manual. It has its own lighting and texture projection. It omits clipping, custom expressions, the voxel bake and screen effects. Edge rounding affects shading only. Higher samples reduce grain, especially on polished finishes.

## Expressions

An expression returns one GLSL `vec3`. For example, `mix(base, spectrum(0.2 + v - t), 0.35)` gives a moving spectral finish. Try Oxide film, Thin film, Luminous contours or Layered alloy. A rejected expression leaves the last successful shader active.

Open **Examples** to compare two six-second recordings. **Matte blue** uses a diffuse finish and a subtle blue tint. **Displacement** shows the calculated magnitude on a fixed scale in millimetres. Both use a plain light background. **Open live in Media** solves the steel rotor once in a separate worker and reuses its surface on later visits. Close Media to return to your own model.

For the same lighting on another surface, choose **Surface → Finish → Matte**, disable **PBR lighting** and choose **Frost**. Use **Field mix** to control how much of the numerical result is visible. The earlier **Oxide film** style remains available in **GLSL**.

The [recording workflow](../../.github/workflows/shader-previews.yml) samples the workbench in Fine preview mode at 150 phases. A GitHub-hosted runner encodes the lossless frames as looping animated WebP files for the gallery and as GIFs for the README. Playback runs at 25 fps independently of solver speed. Reduced motion and data-saving preferences select a still PNG by default.

| Input | Meaning |
|---|---|
| `P`, `D` | Reference position and displayed displacement before the Shape slider. Both are normalized by the model half-extent. D includes load scaling. |
| `v`, `t` | Scalar normalized to the display range and time normalized to the clip. Missing scalars become zero. |
| `N`, `env`, `base` | Camera-space shading normal, procedural studio reflection and current surface color. |
| `ramp(v)`, `bands(x)`, `spectrum(x)` | Selected palette, antialiased periodic lines and a cyclic color ramp. |

Artistic styles hide the numerical legend. Expressions change color only. Solver input and physical units stay unchanged.

## Deliverables

Choose landscape, portrait, square or 4 × 5. **Size** is the shorter dimension. The 2160 landscape setting produces 3840 × 2160 pixels.

- Export a single PNG, a silent WebM video or a numbered PNG sequence in ZIP. Transparency is available for PNG. The short shutter averages three camera and shader samples around each movie frame with the physical state held fixed.
- WebM needs a supported local WebCodecs encoder. PNG sequences are lossless. See [export and topology details](MEDIA-EXPORT.md) for size limits.
- [GLB](MEDIA-GLB.md) carries geometry and field colors. Single-state deformable captures can include a morph cycle. Multi-frame studies export the selected state. Sections, photo finishes, shader effects and lighting stay in the image exports.

## Implementation plan and scope

| Stage | Implemented in 0.17 |
|---|---|
| Simulation data | Independent adapters for meshes, fields, particles and curves. Explicit unit ranges, sample times and displacement factors. |
| Live simulation | Dedicated particle and topology workers, bounded presentation queues and restricted linear superposition. |
| Shading | Surface and section passes, field expressions, PBR textures, lighting, ambient bake, depth and coverage smoothing. |
| Production | Camera paths, saved recipes, frame-indexed movie encoding, progressive still tracing and GLB interchange. |
| Verification | Solver replay comparisons, blocked-render tests, numerical edge tests, browser exports and CPU regressions. |

Future work includes mesh-driven fluid surface reconstruction, exact field evaluation inside cut solids, motion vectors for deformation blur and topology on imported CAD domains. These capabilities are outside this build.

## References and credits

[Flux](https://github.com/gokayfem/flux-topology-optimization) informed the topology and field workflow. [Sections](https://github.com/gokayfem/sections) informed the cut controls and camera design. [GLSL Studies](https://github.com/gokayfem/glsl-studies) and its [deformation studies](https://github.com/gokayfem/glsl-studies/tree/main/deformation) informed the procedural material controls. GFEM uses its own implementations. It does not bundle those projects, films or soundtracks.

[Empty Workshop](MEDIA-ENV.md) is by Sergej Majboroda. [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry) was photographed by Dimitrios Savva and processed by Rico Cilliers. The embedded panorama and 1K diffuse and OpenGL normal maps are [CC0 assets from Poly Haven](https://polyhaven.com/license).
