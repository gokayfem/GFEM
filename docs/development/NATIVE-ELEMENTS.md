# Run mixed-element cases with the native library

This optional command reads the element library's static, stepped, transient and modal JSON models and writes JSON results. The same JavaScript model code runs in the browser and Node. With this adapter, the Blood shared library runs continuum and constitutive kernels, Bushing2 stiffness, the modal eigensolver, sparse scatter, sparse Cholesky, band solves and the hard-contact and friction iterations. JavaScript handles model setup, symbolic ordering, constraint elimination, member and shell formulations, Newton and Newmark integration, and output. The browser and the separate `native/gfem` solver need no Koffi installation.

## Setup

Use x64 Node.js on Windows x64, or 64-bit Node.js on Linux or macOS. This path was tested with Node 24.15.0 on Windows and [Koffi](https://koffi.dev/) 3.6.0. Build the matching library using the [build instructions](../GUIDE.md#verify-and-rebuild): `native/gfem.dll` on Windows, `native/libgfem.so` on Linux or `native/libgfem.dylib` on macOS. Both the library and the npm package execute native code. Use trusted builds.

From the GFEM source directory, the following PowerShell commands install Koffi in a separate directory and select it for the current shell. The adapter also supports a regular local installation found by `require("koffi")`.

```powershell
npm --prefix ..\ffi-tool install --registry=https://registry.npmjs.org --ignore-scripts --save-exact koffi@3.6.0
$env:KOFFI_MODULE = (Resolve-Path ..\ffi-tool\node_modules\koffi).Path
node tests/native/test-native-elements.cjs
```

On Linux and macOS:

```sh
sh native/build.sh
mkdir -p ../ffi-tool
npm --prefix ../ffi-tool install --registry=https://registry.npmjs.org --ignore-scripts --save-exact koffi@3.6.0
export KOFFI_MODULE="$(cd ../ffi-tool/node_modules/koffi && pwd)"
node tests/native/test-native-elements.cjs
```

CI runs this test and `tests/native/test-project-native.cjs` on Linux.

The parity test requires `native/gfem.wasm`. It compares the returned numbers for every element example, all supported plane models, a braced frame and additional thermal cases. It also runs a separate CLI process and checks that existing results are preserved. Agreement measures consistency between two builds of shared code. It does not establish the accuracy of an element formulation.

## Solve a case

```powershell
node -e "require('node:fs').writeFileSync('case.json', JSON.stringify(require('./src/models/element-examples')('Mixed'), null, 2), {flag:'wx'})"
node src/solver/native-elements.js case.json results.json
```

Use unused filenames. The first command creates an editable braced portal frame. Skip it if you already have an element library model. The input must include `nodes`, `elements`, properties, supports and any loads. Node indices start at zero. Nodal components follow X, Y, Z, rotation X, rotation Y, rotation Z. Use `null` for a free component in a support. The separate parametric Static Structural case format and native GFEM1/GFEM2 text decks use different readers.

For a history example, run these commands with new filenames. The [advanced guide](../physics/ADVANCED.md) describes the load factors, restart options and material restrictions. For the contact and load examples replace `require('./src/models/advanced-examples').pulse` below with `require('./src/models/contact-examples').twoLoads()`, `require('./src/models/contact-examples').hardPin(require('./examples/lug.json'))`, `require('./src/models/hertz')(0)` or `require('./src/models/slider')()`.

```powershell
node -e "require('node:fs').writeFileSync('pulse.json', JSON.stringify(require('./src/models/advanced-examples').pulse), {flag:'wx'})"
node src/solver/native-elements.js pulse.json pulse-result.json
```

For the 0.7 [modal example](../physics/ADVANCED.md#natural-frequencies), use `require('./src/models/modal-example')()` in place of `require('./src/models/element-examples')('Mixed')` in the first command. For a six-axis connector use `require('./src/models/element-examples')('Bushing2')`.

The output preserves input node and element order. For modal analysis, `modal.modes` contains frequencies and mass-normalized vectors, `U` holds the first mode and `residual` is the maximum relative eigenpair residual. Static force, energy and stress fields are absent. For other analyses the top-level fields describe the final state. The CLI writes the result object directly. Keep the original input for editing.

| Field | Meaning |
|---|---|
| `U` | Displacements in mm and rotations in radians. Inactive components are zero. |
| `R`, `f`, `fixed` | Constraint reactions, applied nodal loads and constraint flags. Equation participants are flagged too. Translational forces are in N and moments in N·mm. |
| `energy` | Sum of element energies in N·mm. |
| `residual` | Maximum equilibrium residual including the reduced equations where applicable. Translational and rotational components have different units. |
| `results` | Per-element energy, stress samples in MPa and peak equivalent stress where available. Local axes and resultants depend on the element. |
| `nd`, `width` | Active degree-of-freedom count and nominal band width, even for sparse solves. |
| `solver` | Method, free component count and factor storage entries. |
| `steps` | Requested equilibrium frames. Newton cases include a restart checkpoint. Elastic hard contact reports reaction and cumulative friction work in each frame under `contact`. |
| `transient`, `inertiaAndDamping` | Time frames and energy diagnostics, plus final nodal inertia and damping forces. |

The CLI prints a short summary to standard error and returns a nonzero status on failure. A solve uses the same element library size limits as the browser.

## Embed in Node

```js
const {makeNative} = require("./src/solver/native-elements")
const {solve} = require("./src/mechanics/elements")
const model = require("./src/models/element-examples")("Hex8I")
const rt = makeNative()
try {
  console.log(solve(model, rt).energy)
} finally {
  rt.close()
}
```

`makeNative(libpath)` accepts an explicit library path. `makeNative.library` is the default file name for the current platform. Keep one runtime active at a time and use it synchronously on the calling thread. The adapter registers that thread with Blood and unregisters it on close. The adapter keeps the library mapped until process exit so thread cleanup cannot reference unloaded code. Exit Node before replacing the library.
