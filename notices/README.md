# GFEM notices index

This index maps each component of GFEM to its files, its license and whether it ships in the application. "Shipped" means included in the built application, `dist/GFEM.html`, and in the hosted site produced by `node scripts/build-web.js --site`. Paths are relative to the repository root.

## Software and assets

| Component | Files | License | Notice | Shipped |
| --- | --- | --- | --- | --- |
| GFEM original code | `src/`, `web/`, `native/*.blood`, `native/main.c`, `scripts/`, `tools/`, `tests/` | MIT, Copyright (c) 2026 gokayfem | [LICENSE](../LICENSE), copied as `web/mit` | Yes, except `scripts/`, `tools/`, `tests/` and native sources. Notice under Help (?) → Software licenses. The site also serves `LICENSE`. |
| Blood 0.0.28 compiler runtime | Compiled into `native/gfem.wasm`. The compiler is installed separately. | MIT, Copyright (c) 2026 Anomaly | [BLOOD-LICENSE.txt](BLOOD-LICENSE.txt) | Yes. Notice under Help (?) → Software licenses. |
| Blood third-party works | Upstream Blood paths listed in the notice. Which of them reach `gfem.wasm` has not been determined. | Various, listed per entry | [BLOOD-THIRD-PARTY-NOTICES.md](BLOOD-THIRD-PARTY-NOTICES.md) | Notice not shipped. |
| Unicode data used by Blood | Upstream Blood standard library only. No GFEM file is known to include it. | Unicode License V3 | [UNICODE-LICENSE.txt](UNICODE-LICENSE.txt) | Notice not shipped. |
| LLVM-MinGW runtime | Linked into a locally built `native/gfem.dll` by `native/windows.py` | Apache 2.0 with LLVM exceptions, and legacy NCSA | [LLVM-MinGW.txt](LLVM-MinGW.txt) | No. The DLL is not committed. |
| SPlisHSPlasH | `native/sph-core.blood`, `native/sph-viscosity.blood`, and the pressure methods in `native/sph-*.blood` | MIT, Copyright (c) 2016 Jan Bender | [SPlisHSPlasH.txt](SPlisHSPlasH.txt) | Yes, in `gfem.wasm`. Notice under Help (?) → Software licenses. |
| Instant Meshes | `native/orientation.blood`, `native/positions.blood` | BSD 3-Clause with an enhancements clause | [Instant-Meshes.txt](Instant-Meshes.txt) | Yes, in `gfem.wasm`. Notice under Help (?) → Software licenses. |
| Manifold 4.0.0 (manifold-3d) | `native/manifold/manifold.mjs`, `native/manifold/manifold.wasm` | Apache 2.0, Copyright the Manifold contributors | [Manifold.txt](Manifold.txt) | Yes. Notice in the solid operations dialog. |
| Shader Skills camera | `web/shaders/camera.glsl` | MIT, Copyright (c) 2026 gokayfem | [Shader-Skills.txt](Shader-Skills.txt) | Yes. The identical text in `web/mit` is shown under Help (?) → Software licenses. |
| Source Sans 3 | `web/assets/fonts/*.woff2`, `web/styles/fonts.css` | SIL Open Font License 1.1 | [Source-Sans-3.txt](Source-Sans-3.txt) | Yes. Notice under Help (?) → Software licenses. |
| Empty Workshop panorama (Poly Haven) | `web/assets/hall.hdr` | CC0 1.0 | [MEDIA-ENV.md](../docs/media/MEDIA-ENV.md) | Yes. |
| Rock Boulder Dry textures (Poly Haven) | `web/assets/Diffuse.jpg`, `web/assets/nor_gl.jpg` | CC0 1.0 | [MEDIA.md](../docs/media/MEDIA.md) | Yes. |
| Shader gallery previews | `web/assets/previews/` | Captured from GFEM by `tools/media/capture-shaders.cjs`. No separate license recorded. | None | Yes. Embedded in `GFEM.html` and served as separate files on the site. |

## Material data

Per-group details are in [materials/NOTICES.md](../materials/NOTICES.md).

| Component | Files | License | Notice | Shipped |
| --- | --- | --- | --- | --- |
| FreeCAD material cards | `materials/freecad.json`, `materials/freecad-source/` | Per card: LGPL 2.0 or later, LGPL 2.1 or later, CC BY 3.0, CC BY 4.0, CC BY-SA 4.0 | [LGPL-2.0-or-later.txt](LGPL-2.0-or-later.txt), [LGPL-2.1-or-later.txt](LGPL-2.1-or-later.txt), [NOTICES.md](../materials/NOTICES.md) | Extracted data and notices yes, under Material library → Data notices. Source cards stay in the repository. |
| GNU GPL version 2 text | `notices/GPL-2.0-only.txt` | Companion text only. See below. | [GPL-2.0-only.txt](GPL-2.0-only.txt) | Yes, under Data notices. |
| Crystal elastic data | `materials/crystals.json` | CC0 1.0 | [NOTICES.md](../materials/NOTICES.md) | Yes. |
| CoolProp fluid states | `materials/fluids.json` | Computed output. CoolProp itself is MIT. | [NOTICES.md](../materials/NOTICES.md) | Yes. |
| Journal article data | `materials/alloys.json`, `nonmetals.json`, `specialty.json`, `directional.json`, `fea.json` | CC BY 4.0, except two sources with no license recorded | [ATTRIBUTIONS.md](../materials/ATTRIBUTIONS.md) | Yes. |
| PyAnsys examples | Part of `materials/ansys.json` | MIT | [ANSYS.md](../materials/ANSYS.md) | Yes. |
| Other cited data and name indexes | `materials/grades.json`, `design.json`, `examples.json`, `comsol.json`, `abaqus.json`, `laws.json`, rest of `ansys.json` | No license recorded | [NOTICES.md](../materials/NOTICES.md) | Yes. |
| Material inventory | `materials/inventory.csv` | Same terms as each source record | [NOTICES.md](../materials/NOTICES.md) | No. |

## Optional tools installed separately

These are used by development or optional workflows. None is included in the repository or the application.

| Component | Used by | License |
| --- | --- | --- |
| OMP (`@oh-my-pi/pi-coding-agent`) | `tools/agent/` | MIT for original OMP code. Review its third-party notices before redistribution. |
| Gmsh Python package | `tools/cad/` | Installed by the user. Not bundled. |
| CalculiX, SPlisHSPlasH checkout | `tools/validation/` | Supplied by the user. Not bundled. |
| PrusaSlicer | `tools/print/slice.js`, `tests/integration/` | Supplied by the user. Not bundled. |
| PyYAML, CoolProp, NumPy, periodictable | `materials/generate.py` | Installed by the user. Not bundled. |
| Playwright | `tests/browser/` | Installed by the user or CI. Not bundled. |

## Notes

**GPL-2.0-only.txt.** A search of the repository, including `materials/freecad-source/`, on 2027-01-02 found no component licensed under the GNU GPL. Apart from the build script that bundles this file, the only references are inside other license texts: the two LGPL texts and the GPLv2 compatibility clause of the LLVM exception. Section 3 of LGPL 2.0 and LGPL 2.1 allows a recipient to apply the ordinary GPL version 2 to a copy instead, and this file accompanies those texts for that reason. GFEM has not made that choice. The file is retained as the conservative option. Some optional external tools listed above, such as Gmsh, CalculiX and PrusaSlicer, have their own copyleft licenses but are not distributed here.

**Manifold.** The solid operations worker includes manifold-3d 4.0.0 (manifold.js renamed to manifold.mjs, and manifold.wasm) from https://github.com/elalish/manifold. Copyright the Manifold contributors. Distributed under the [Apache License 2.0](Manifold.txt). The standalone build adapts the ES module export and module URL for a classic inline worker.

**Blood notices.** `BLOOD-LICENSE.txt` and `BLOOD-THIRD-PARTY-NOTICES.md` were previously named `LICENSE` and `THIRD-PARTY-NOTICES.md`. They describe the upstream Blood project, and the paths inside them refer to that project. The Manifold entry that had been appended to the Blood notices now lives in this index.
