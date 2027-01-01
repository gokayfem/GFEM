# Preconditioned conjugate gradients

Choose a solver in Elements or a structural Project study, or set the model's `solver` field in the Node driver. Auto retains its direct solver selection. The standalone structured-mesh CLI uses its own band implementation.

| Solver | Preconditioner | Blood entry point |
| --- | --- | --- |
| `pcg` | Jacobi diagonal scaling | `gfem_pcg` |
| `pcg-mg` | Symmetric aggregation multigrid V-cycle | `gfem_pcgm` |
| `pcg-schwarz` | Overlapping additive Schwarz with a coarse correction for multiple blocks | `gfem_pcgm` |

## Supported problem

Small-strain, fully integrated linear static Hex8 or Tet4 solids with Cartesian prescribed displacements are supported. Nonzero prescribed values enter the reduced force through the stiffness coupling. The solver excludes local support axes, constraint equations, obstacles, contact, stepped, transient and modal analyses, nonlinear materials, B-bar and structural members. Fully prescribed models require no iterations.

[src/solver/system.js](../../src/solver/system.js) assembles the original lower CSC sparsity pattern for free DOFs. It calls the existing [Blood scatter](../../native/assemble.blood) without symbolic Cholesky fill. Each face-connected solid component must restrain all six rigid translations and rotations. A twice-orthogonalized rank test examines the support rows using the component's first node as the rotation origin. This check runs even with unloaded parts because a zero residual alone cannot establish uniqueness. It is conservative for parts joined only by edges or nodes. It cannot detect every ill-conditioned or invalid geometry. Check mesh quality and compare with a direct solve when motion or residuals are questionable.

## Multigrid and Schwarz setup

The [JavaScript driver](../../src/solver/preconditioned.js) expands the symmetric matrix into full CSR for setup, limited to 160,000 free DOFs and 8 million full entries. Elements model limits can bind earlier. Each builder packs its data once per prepared operator. One synchronous [Blood call](../../native/multilevel.blood) per right-hand side performs all PCG iterations, including the preconditioner applications and residual checks, in WebAssembly or the native library.

- [Multigrid](../../src/solver/mg.js) aggregates strongly coupled nodes by displacement component and builds Galerkin coarse matrices. [Blood](../../native/multigrid.blood) sweeps forward and backward with Gauss–Seidel. A terminal level of at most 144 DOFs uses dense Cholesky. If coarsening stalls or reaches the storage or 12-level limit above that size, the terminal solve uses symmetric Gauss–Seidel.
- [Schwarz](../../src/solver/schwarz.js) partitions nodes into cores of up to 96 free DOFs and adds up to 48 neighboring DOFs per core. JavaScript factors each local block and, for multiple cores, a coarse translation system of up to 384 DOFs. [Blood](../../native/schwarz.blood) adds the local and coarse corrections in one process. Packed factors are limited to 128 MiB.

Both variants report `solver.method` as `pcg`. Inspect `solver.preconditioner` for `mg` or `schwarz`, then `levels` or `subdomains` and `coarseDofs`. The `entries` count covers the lower CSC operator. `extraEntries` counts packed setup and scratch storage in double-sized units. Temporary setup data and runtime copies add to peak memory.

## Native interface and stopping

[native/iterative.blood](../../native/iterative.blood) exports `gfem_pcg` through [native/gfem.h](../../native/gfem.h), [src/solver/bridge.js](../../src/solver/bridge.js) and [src/solver/native-elements.js](../../src/solver/native-elements.js). All buffers must remain valid for the entire synchronous call. Use disjoint writable buffers.

| Slice in call order | Type and length | Contents |
| --- | --- | --- |
| ptr | u32, n+1 | Zero-based CSC column offsets |
| col | u32, nnz | Increasing row indices starting at each diagonal |
| a | f64, nnz | Finite lower triangle of a symmetric positive definite operator |
| b | f64, n | Reduced force |
| out | f64, n+2 | Solution, iteration count, relative residual |
| r, p, y | f64, n each | Separate mutable work vectors |

For `gfem_pcgm`, insert the packed h and d slices after b and append a mutable work vector as specified in the [ABI](../development/ABI.md#iterative-sparse-solution).

Both kernels start at zero, normalize the force by its largest absolute entry, apply the selected preconditioner during iteration and rescale the converged solution. A zero load returns zero solution and zero iterations. When the recursive residual reaches the target, recompute b − Ax from the matrix and restart if needed. Require ‖b − Ax‖₂ / ‖b‖₂ ≤ 10⁻¹⁰ in normalized coordinates. Result metadata reports iterations, relativeResidual, free DOFs and stored entries. Elements independently checks equilibrium from the original element forces after recovery.

The kernel returns 1 on success, 0 for invalid input, −4 for nonpositive diagonal or search curvature and arithmetic breakdown, and −6 for exhausted work. Discard all output on failure. At most 5,000 iterations are allowed. Before zero-based iteration i, stop if i exceeds 4n + 100 or i × nnz exceeds 250 million. A direct low-level caller is responsible for positive definiteness. Compatible singular systems can converge without exposing a zero denominator. The Elements support guard is outside the kernel. No automatic fallback occurs. Jacobi scaling may be insufficient for strongly contrasting materials, fine meshes, near incompressibility or poor element shapes.

## Multilevel checks

Run `node tests/unit/test-multilevel.js` to compare displacements, reactions, stress and energy with sparse and diagonal PCG solutions. The test also reconstructs free residuals from element forces and checks repeated solves. Add `--native` for the native library with Koffi. Add `--bench` to measure full solves including setup and stress recovery.

## Diagonal PCG validation and measurements

Run `node tests/unit/test-pcg.js`. With Koffi and a locally built native library, use `node tests/unit/test-pcg.js --native` to include it. KOFFI_MODULE can point to an external installation. The [test](../../tests/unit/test-pcg.js) covers both solid types, nonzero prescribed motion, zero and extremely scaled right-hand sides, disconnected and underconstrained models, unsupported features, invalid coefficients and zero search curvature. Both engines passed. The existing native suite also passed 118 cases and the CLI check.

Run `node tests/benchmarks/bench-pcg.cjs` to repeat the comparison, or add `--wasm-only` to skip the native library. The [recorded results](../audit/pcg-timings.json) include separate assembly, numerical factorization and solve times. The table gives median milliseconds for one new system and one right-hand side before stress recovery. The model is a fixed 96 × 24 × 24 mm beam with a distributed 100 N transverse tip load. Each solver had two warmups and five measured runs in alternating order on an AMD Ryzen 7 5800X. The timer excludes file parsing, mesh generation and runtime startup.

| Hex8 cells | Free DOFs | PCG iterations | WASM sparse | WASM PCG | DLL sparse | DLL PCG |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 32 | 216 | 42 | 2.61 | 2.78 | 1.68 | 2.12 |
| 256 | 1200 | 89 | 29.33 | 20.72 | 23.62 | 17.63 |
| 864 | 3528 | 134 | 203.21 | 78.31 | 174.54 | 68.20 |

The smallest mesh favored direct solution. On the largest, PCG stored 115,479 lower CSC entries and the direct factor stored 635,742. These counts omit work vectors, temporary storage, element data and runtime copies. The direct solver can reuse factors across loads. This experiment covers a single geometry and load path.

The benchmark compares every timed displacement vector with the WebAssembly sparse solution. It separately recovers all stress samples, reactions and energy. Across these cases the largest infinity-norm difference divided by the corresponding reference norm was below 2.65 × 10⁻¹². Maximum PCG free force residual was 1.28 × 10⁻⁹ N. Agreement checks the algebraic solve on each mesh. Physical discretization error remains.
