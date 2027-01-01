# GFEM

GFEM is a mechanical simulation workbench that runs in your browser. Build a mesh, assign materials, apply loads to named surfaces and inspect the response. Solver kernels written in the Blood language run through WebAssembly for simulation and triangle measurements. WebGL 2 draws the viewport. Geometry Generation uses WebGPU compute for shading normals when available, with a CPU fallback. Model files stay on your device.

[**Open GFEM**](https://gokayfem.github.io/GFEM/) · [Six-spoke rotor](https://gokayfem.github.io/GFEM/#rotor) · [Adaptive cantilever](https://gokayfem.github.io/GFEM/#adaptive) · [Print preparation](https://gokayfem.github.io/GFEM/#print) · [Shader examples](https://gokayfem.github.io/GFEM/#examples) · [Documentation](docs/README.md)

[![GFEM showing peak von Mises stress in MPa on a loaded six-spoke rotor](docs/media/workbench-stress.gif)](https://gokayfem.github.io/GFEM/#stress)

[**Open the live rotor study**](https://gokayfem.github.io/GFEM/#stress) to inspect a Ø152 mm steel rotor under an eccentric drive load. The camera orbits a single solved load case. Colors show each element’s peak von Mises stress in MPa. The view magnifies deformation ×196.6.

## Try a study

1. Open the [rotor study](https://gokayfem.github.io/GFEM/#rotor) and select **Setup → Edit load values…**.
2. Apply a change and select **Run study**. Check the reaction balance, then inspect displacement and stress.
3. Select **True scale** to remove display magnification. Open **Media** to cycle the solved linear response.

For offline use, download [GFEM.html](https://github.com/gokayfem/GFEM/releases/latest/download/GFEM.html) (or the [GitHub Pages copy](https://gokayfem.github.io/GFEM/GFEM.html)) and open the saved file in a browser. The page contains its solver, shaders, example models and material library. No server or package installation is required.

<details>
<summary>More rotor views · Matte blue and displacement</summary>

[**Matte blue**](https://gokayfem.github.io/GFEM/#examples/film) shows the shape under soft, diffuse lighting. [**Displacement**](https://gokayfem.github.io/GFEM/#examples/enamel) maps motion in millimetres. Both Media recordings cycle the solved linear response from 0 to 200% load.

![GFEM Media showing deformation of a matte blue rotor](docs/media/workbench-film.gif)

![GFEM Media revealing the numerical displacement field on the rotor](docs/media/workbench-enamel.gif)

Choose **Open live in Media** to orbit the part and edit its GLSL without replacing your current project.

</details>

## What you can study

| Task | Guide |
| --- | --- |
| Explore the R7 radial engine, create curves and edit triangulated surfaces | [Geometry Generation](docs/development/GEOMETRY.md) |
| Build solid, shell and member models | [Elements](docs/physics/ELEMENTS.md) and [mesh tools](docs/workbench/MESH-TOOLS.md) |
| Combine loads, restraints and material assignments | [Project](docs/workbench/PROJECT.md), [materials](materials/LIBRARY.md) and [units](docs/workbench/UNITS.md) |
| Examine time histories, impact and plastic deformation | [Studies](docs/physics/STUDIES.md) and [worked examples](docs/GUIDE.md#worked-examples) |
| Inspect refinement, modes and convergence | [Convergence](docs/physics/CONVERGENCE.md) and [iterative solvers](docs/physics/PCG.md) |
| Orient a part, inspect layers and export to a slicer | [3D printing and design examples](docs/workbench/PRINT.md) |
| Simulate particle fluids, optimize a 2D cantilever or visualize solved fields | [Spatial tools](docs/physics/SPATIAL.md) and [Media](docs/media/MEDIA.md) |

This is research software. Check model assumptions, units, reactions and mesh convergence before interpreting results. The [guide](docs/GUIDE.md) describes limitations and which workflows use saved results. Large studies and high-quality rendering can place sustained loads on a computer.

## Optional AI assistant

**Assistant** opens a conversation that follows you across workspaces. Its slash commands, such as `/inspect`, run in the browser and stage Project changes for review.

Natural-language chat is optional and uses [oh-my-pi](https://omp.sh/docs/install) (OMP), a separate AI coding agent that connects to a model provider you sign in to. OMP chat works only with a local copy of GFEM. It needs a checkout of this repository, Bun and the companion started with `npm run assistant`, which serves GFEM at a private address on your own computer. The hosted site and the offline file cannot connect to OMP.

[![GFEM and OMP creating a six-spoke rotor study, reviewing the fixed hub and drive load, then checking displacement, von Mises stress and reactions](docs/media/omp-rotor.gif)](docs/development/ASSISTANT.md#recreate-the-rotor-study)

**From OMP chat to a solved rotor.** OMP scales the six-spoke mesh to Ø190 × 24 mm, clamps the hub bore and distributes a 1,000 N force over the drive hole. Review the proposal, select **Apply**, then **Run study** in GFEM. OMP can read the solved results and check the reactions.

[Recreate the study with OMP](docs/development/ASSISTANT.md#recreate-the-rotor-study) · [Download the Project inputs](https://raw.githubusercontent.com/gokayfem/GFEM/main/examples/omp-rotor.gfem.json) to run it without OMP

With an image-capable OMP model, attach up to three reference views to request a geometry preview or a Project proposal. Sending shares prompts, attached images and requested model summaries with the configured provider. See the [panel preview](docs/development/assistant-preview.svg) and [Assistant setup](docs/development/ASSISTANT.md) for external MCP access and privacy details.

## Code map

| Area | Where to start |
| --- | --- |
| Solver kernels and C interface | [native/](native/) contains the Blood package, WebAssembly module and native build scripts. |
| Shared physics and study logic | [src/](src/) groups mesh, mechanics, solver and project modules. The Node entry point is [project.js](src/project/project.js). |
| Browser workbench | [web/](web/) separates controls, templates, styles, media, GLSL and assets. [scripts/](scripts/) assembles the offline page at `dist/GFEM.html`. |
| Automation and examples | [tools/](tools/) contains batch, CAD and comparison commands. [examples/](examples/) contains input models and [materials/](materials/) holds the material catalog. |
| Verification | [tests/](tests/) separates unit, native, browser and benchmark suites. [docs/](docs/) contains user guides, reference comparisons and historical measurements. |

## Build and test

Requires Node.js 22 or later. Node.js 24 is recommended.

- `npm run build` produces `dist/GFEM.html` from the checked-in WebAssembly module. The built page is not committed.
- `npm run check` runs lightweight checks of imports, syntax and file compatibility.
- `npm test` runs the solver suite.
- `npm run test:browser` runs the whole browser suite. It needs Playwright.

To build from Blood 0.0.28, use [build.sh](native/build.sh) on Linux or macOS (`--wasm-only` skips the native build) or [build.ps1](native/build.ps1) on Windows. Native executables and shared libraries are built locally. See [the ABI](docs/development/ABI.md), [the build instructions](docs/GUIDE.md#verify-and-rebuild) and [build and release notes](docs/development/BUILD.md).

Release notes are in the [changelog](CHANGELOG.md). Current test results are in [GitHub Actions](https://github.com/gokayfem/GFEM/actions).

## Moving existing work

GFEM imports version 1 project, SI model and Media shot files from the former Forge workbench. The CLI accepts the older brick deck headers. New files use GFEM names. Browser recovery is local to the site or file you opened. Export saved projects and personal materials before switching to GitHub Pages or moving an offline copy.

## Contributing

Include a small reproducible case, its units and an expected result with a solver change. See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and [SECURITY.md](SECURITY.md) to report a vulnerability privately. Please keep confidential models and unlicensed datasets out of issues and pull requests.

## License

Original GFEM code is released under the [MIT License](LICENSE). The interface bundles [Source Sans 3](notices/Source-Sans-3.txt) under the SIL Open Font License. Third-party code, textures and material cards retain their individual terms. See [software notices](notices/README.md), [material credits and editable sources](materials/NOTICES.md) and [environment assets](docs/media/MEDIA-ENV.md).
