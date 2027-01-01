# GFEM

[Open the workbench](https://gokayfem.github.io/GFEM/) · [Six-spoke rotor](https://gokayfem.github.io/GFEM/#rotor) · [Adaptive cantilever](https://gokayfem.github.io/GFEM/#adaptive) · [User guide](GUIDE.md)

GFEM is a mechanical simulation workbench. Build a mesh, assign materials, apply loads to named surfaces and inspect the response. Blood kernels run on the CPU through WebAssembly. The browser handles study setup, plots and WebGL 2 graphics. Model files stay on your device.

## Try a study

1. Open the rotor example and select **Setup → Edit load values**.
2. Apply a change and select **Run study**. Check the reaction balance, then inspect displacement and stress.
3. Select **True scale** to remove display magnification. Open **Media** to cycle the solved linear response.

For offline use, download [GFEM.html](https://raw.githubusercontent.com/gokayfem/GFEM/main/GFEM.html) and open the saved file in a browser. The page contains its solver, shaders, example models and material library. No server or package installation is required.

## What you can study

| Task | Guide |
| --- | --- |
| Build solid, shell and member models | [Elements](ELEMENTS.md) and [mesh tools](MESH-TOOLS.md) |
| Combine loads, restraints and material assignments | [Project](PROJECT.md), [materials](materials/LIBRARY.md) and [units](UNITS.md) |
| Examine time histories, impact and plastic deformation | [Studies](STUDIES.md) and [worked examples](GUIDE.md) |
| Inspect refinement, modes and convergence | [Convergence](CONVERGENCE.md) and [iterative solvers](PCG.md) |
| Simulate particle fluids, optimize a 2D cantilever or visualize solved fields | [Spatial tools](SPATIAL.md) and [Media](MEDIA.md) |

This is research software. Check model assumptions, units, reactions and mesh convergence before interpreting results. The [guide](GUIDE.md) describes limitations and which workflows use saved results. Large studies and high-quality rendering can place sustained loads on a computer.

## Build and test

With Node.js 24, run `node build-web.js` to assemble the offline page from the checked-in WebAssembly module. Run `node test-legacy-import.js` for a lightweight format check. The full `node verify.js --wasm-only` suite runs solves.

To build from Blood 0.0.28, see [build.sh](build.sh) for Linux or [build.ps1](build.ps1) for Windows. Native executables and shared libraries are built locally. See [the ABI](ABI.md) and [the build instructions](GUIDE.md#verify-and-rebuild).

The initial 0.18 module retains the solver instructions and data from the previous release. Its 41 solver exports were renamed to `gfem_*`. Native clients must rebuild against `gfem.h`. Historical reports and logs refer to the original measurements, with names updated for this distribution. Current test results are in [GitHub Actions](https://github.com/gokayfem/GFEM/actions).

## Moving existing work

GFEM imports version 1 project, SI model and Media shot files from the former Forge workbench. The CLI accepts the older brick deck headers. New files use GFEM names. Browser recovery is local to the site or file you opened. Export saved projects and personal materials before switching to GitHub Pages or moving an offline copy.

## Contributing

Include a small reproducible case, its units and an expected result with a solver change. Rebuild `GFEM.html` after modifying its sources. Please keep confidential models and unlicensed datasets out of issues and pull requests.

## License

Original GFEM code is released under the [MIT License](LICENSE). Third-party code, textures and material cards retain their individual terms. See [software notices](notices/), [material credits and editable sources](materials/NOTICES.md) and [environment assets](MEDIA-ENV.md).
