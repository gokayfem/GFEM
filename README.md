# GFEM

[Shader examples](https://gokayfem.github.io/GFEM/#examples) · [Six-spoke rotor](https://gokayfem.github.io/GFEM/#rotor) · [Adaptive cantilever](https://gokayfem.github.io/GFEM/#adaptive) · [Print preparation](https://gokayfem.github.io/GFEM/#print) · [Documentation](docs/README.md)

[![GFEM and OMP creating a six-spoke rotor study, reviewing the fixed hub and drive load, then checking displacement, von Mises stress and reactions](docs/media/omp-rotor.gif)](docs/development/ASSISTANT.md#recreate-the-rotor-study)

**From OMP chat to a solved rotor.** OMP scales the six-spoke mesh to Ø190 × 24 mm, clamps the hub bore and distributes a 1,000 N force over the drive hole. Review the proposal, select **Apply**, then **Run study** in GFEM. OMP can read the solved results and check the reactions.

[Recreate the study with OMP](docs/development/ASSISTANT.md#recreate-the-rotor-study) · [Download the Project inputs](https://raw.githubusercontent.com/gokayfem/GFEM/main/examples/omp-rotor.gfem.json) · [Open GFEM](https://gokayfem.github.io/GFEM/)

<details>
<summary>Original Ø152 mm rotor · Stress, matte blue and displacement</summary>

[![GFEM showing peak von Mises stress in MPa on a loaded six-spoke rotor](docs/media/workbench-stress.gif)](https://gokayfem.github.io/GFEM/#stress)

[**Open the stress study**](https://gokayfem.github.io/GFEM/#stress) to inspect the rotor under an eccentric drive load. The camera orbits a single solved load case. Colors show each element’s peak von Mises stress in MPa. The view magnifies deformation ×196.6.

[**Matte blue**](https://gokayfem.github.io/GFEM/#examples/film) shows the shape under soft, diffuse lighting. [**Displacement**](https://gokayfem.github.io/GFEM/#examples/enamel) maps motion in millimetres. Both Media recordings cycle the solved linear response from 0 to 200% load.

![GFEM Media showing deformation of a matte blue rotor](docs/media/workbench-film.gif)

![GFEM Media revealing the numerical displacement field on the rotor](docs/media/workbench-enamel.gif)

Choose **Open live in Media** to orbit the part and edit its GLSL without replacing your current project.

</details>

GFEM is a mechanical simulation workbench. Build a mesh, assign materials, apply loads to named surfaces and inspect the response. Blood kernels run through WebAssembly for simulation and triangle measurements. Geometry Generation uses WebGPU compute for shading normals when available, with a CPU fallback. WebGL 2 draws the viewport. Model files stay on your device.

## Try a study

1. Open the rotor example and select **Setup → Edit load values**.
2. Apply a change and select **Run study**. Check the reaction balance, then inspect displacement and stress.
3. Select **True scale** to remove display magnification. Open **Media** to cycle the solved linear response.

For offline use, download [GFEM.html](https://raw.githubusercontent.com/gokayfem/GFEM/main/dist/GFEM.html) and open the saved file in a browser. The page contains its solver, shaders, example models and material library. No server or package installation is required.

## What you can study

Open **Assistant** for a persistent conversation across workspaces. Local commands stage Project changes for review. With an image-capable oh-my-pi model, attach up to three reference views to request a geometry preview or a Project proposal. Sending shares prompts, attached images and requested model summaries with the configured provider. See the [panel preview](docs/development/assistant-preview.svg) and [Assistant setup](docs/development/ASSISTANT.md) for external MCP access and privacy details.

| Task | Guide |
| --- | --- |
| Explore the R7 radial engine, create curves and edit triangulated surfaces | [Geometry Generation](docs/development/GEOMETRY.md) |
| Build solid, shell and member models | [Elements](docs/physics/ELEMENTS.md) and [mesh tools](docs/workbench/MESH-TOOLS.md) |
| Combine loads, restraints and material assignments | [Project](docs/workbench/PROJECT.md), [materials](materials/LIBRARY.md) and [units](docs/workbench/UNITS.md) |
| Examine time histories, impact and plastic deformation | [Studies](docs/physics/STUDIES.md) and [worked examples](docs/GUIDE.md) |
| Inspect refinement, modes and convergence | [Convergence](docs/physics/CONVERGENCE.md) and [iterative solvers](docs/physics/PCG.md) |
| Orient a part, inspect layers and export to a slicer | [3D printing and design examples](docs/workbench/PRINT.md) |
| Simulate particle fluids, optimize a 2D cantilever or visualize solved fields | [Spatial tools](docs/physics/SPATIAL.md) and [Media](docs/media/MEDIA.md) |

This is research software. Check model assumptions, units, reactions and mesh convergence before interpreting results. The [guide](docs/GUIDE.md) describes limitations and which workflows use saved results. Large studies and high-quality rendering can place sustained loads on a computer.

## Code map

| Area | Where to start |
| --- | --- |
| Solver kernels and C interface | [native/](native/) contains the Blood package, WebAssembly module and native build scripts. |
| Shared physics and study logic | [src/](src/) groups mesh, mechanics, solver and project modules. The Node entry point is [project.js](src/project/project.js). |
| Browser workbench | [web/](web/) separates controls, templates, styles, media, GLSL and assets. [scripts/](scripts/) assembles the offline page in [dist/](dist/). |
| Automation and examples | [tools/](tools/) contains batch, CAD and comparison commands. [examples/](examples/) contains input models and [materials/](materials/) holds the material catalog. |
| Verification | [tests/](tests/) separates unit, native, browser and benchmark suites. [docs/](docs/) contains user guides, reference comparisons and historical measurements. |

## Build and test

With Node.js 24, run `npm run build` to assemble the offline page from the checked-in WebAssembly module. Run `npm run check` for lightweight checks of imports, syntax and file compatibility. The full `npm test` suite runs solves.

To build from Blood 0.0.28, see [build.sh](native/build.sh) for Linux or [build.ps1](native/build.ps1) for Windows. Native executables and shared libraries are built locally. See [the ABI](docs/development/ABI.md) and [the build instructions](docs/GUIDE.md#verify-and-rebuild).

The initial 0.18 module retains the solver instructions and data from the previous release. Its 41 solver exports were renamed to `gfem_*`. Native clients must rebuild against `gfem.h`. Historical reports and logs refer to the original measurements, with names updated for this distribution. Current test results are in [GitHub Actions](https://github.com/gokayfem/GFEM/actions).

## Moving existing work

GFEM imports version 1 project, SI model and Media shot files from the former Forge workbench. The CLI accepts the older brick deck headers. New files use GFEM names. Browser recovery is local to the site or file you opened. Export saved projects and personal materials before switching to GitHub Pages or moving an offline copy.

## Contributing

Include a small reproducible case, its units and an expected result with a solver change. Rebuild `GFEM.html` after modifying its sources. Please keep confidential models and unlicensed datasets out of issues and pull requests.

## License

Original GFEM code is released under the [MIT License](LICENSE). The interface bundles [Source Sans 3](notices/Source-Sans-3.txt) under the SIL Open Font License. Third-party code, textures and material cards retain their individual terms. See [software notices](notices/), [material credits and editable sources](materials/NOTICES.md) and [environment assets](docs/media/MEDIA-ENV.md).
