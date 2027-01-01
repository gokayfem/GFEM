# Blood kernel interface

GFEM Mechanical 0.7 extends the v1 Blood interface in namespace `gfem`. Each kernel returns i32 = 1 on success. Ignore all output on failure. Flat slices are pointer and length pairs in C and WebAssembly. Give each mutable slice exclusive storage and use consistent units.

The geometry viewport calls `gfem_surface(x, faces, OUT metrics)` with interleaved XYZ float64 coordinates, zero-based uint32 triangle indices and five float64 outputs per triangle. Each output row contains the oriented unit normal XYZ, area and normalized shape quality (four times the square root of three times area divided by the sum of squared edge lengths). A collapsed triangle produces zeros. Invalid slice lengths, indices and nonfinite inputs return failure.

The following conventions apply to the global brick kernels.

- `x` holds node-major XYZ coordinates. `N=x.length` counts mechanical degrees of freedom, `nn=N/3` counts nodes.
- `h` holds zero-based Hex8 node indices in binary order. Bits 0, 1 and 2 correspond to xi, eta and zeta. `ne=h.length/8`.
- `props` for linear elasticity holds `[E,nu,thermal eigenstrain,density]` per element.
- Band width including the diagonal is `w=3*(1 + largest within-cell node index span)`. The lower triangular index is `row*w+row-col`.
- Arrays use f64 except `h`, `fix` and `quads`, which use u32.

```text
gfem_build(x,h,props, OUT k[N*w], OUT mass[N*w or 0 to skip], OUT b[N thermal rhs], OUT g[200*ne gradients])
gfem_build_i(x,h,props,OUT k[N*w],OUT mass[N*w or 0],OUT b[N],OUT g[425*ne])
gfem_sample_i(h,props,g,u,OUT internal[N],OUT samples[64*ne+1])
gfem_iso(x,q,p,u,OUT result)
gfem_prepare(k,fix[N each 0 or 1], OUT fac[N*w])
gfem_rhs(k,fac,fix,b,f[N applied mechanical force],prescribed[N], OUT u[N])
gfem_sample(h,props,g,u, OUT internal[N incl thermal], OUT samples[64*ne+1]) where last slot summed strain energy. per gauss point xx yy zz xy yz xz vonMises gradU_FrobeniusNorm. GP zeta fastest.
gfem_dynamic(k,mass,fix,forces[(steps+1)*N],dt: scalar, OUT states[(steps+1)*3*N]) homogeneous boundary, no eigenstrain, rest incl zero initial forces. States block per step u,v,a.
gfem_load(x,quads,params,OUT result[4+N]) quads outward cyclic oriented surface. params [mode (0 pressure,1 traction,2 total,3 remote,4 couple),valueX/pressure,valueY,valueZ,offsetX,offsetY,offsetZ]. result area, centroid XYZ, nodal forces XYZ.
gfem_bearing(x,quads,data[2],OUT result[4+N+quads.length/4])
gfem_joint(k,fix,b,f,a[7*nn],OUT fac[N*w],OUT step[N],OUT u[N],OUT ground[N+3])

gfem_mobility(x,h,fix) screens node-connected components for rigid motions.
gfem_stop(k,mass,fix,forces,dt,stop,OUT states) augments dynamics.
gfem_thermal(h,g,props,fix,initial,power,method,OUT states)
gfem_radial([nu,degree],OUT nodes)
gfem_j2(x,OUT y)
gfem_j2solid(h,g,p,u,old,OUT tangent,OUT internal,OUT candidate,OUT stress_out)
gfem_cycle(props,strain,OUT states)
gfem_relax(props,time,strain,OUT result)
gfem_neo(params,OUT result)
gfem_ortho(props,strain,OUT result)
```

Use the prototypes in native/gfem.h. Register each native calling thread using blood_thread_enter and check for zero. Use blood_thread_leave before termination. On failure inspect blood_last_trap_code. Non-success statuses include 0 for invalid data, −1 for mobility, −2 for local cell rejection, −3 for a narrow band and −4 for failed static factorization. Discard all scratch and result arrays on failure. Preflight geometry, dimensions, property ranges, model validity and resource limits before calling kernels. These are low-level numerical routines. Keep constraints, factors, property tables and geometry coherent.

JavaScript exposes makeGFEM(bytes) via src/solver/bridge.js. Load bytes of native/gfem.wasm. The returned runtime.call(name,...args) accepts Float64Array and Uint32Array and scalar dt, writes back outputs and throws on failure. Keep arrays in WASM with runtime.alloc(typedArray). The returned handle supports read(), write(array) and dispose(). Pass the handle directly to call. Dispose handles after their final use. Discard a trapped runtime.

## Build outputs and verification

`sh native/build.sh` builds `native/libgfem.so` on Linux or `native/libgfem.dylib` on macOS, the `native/gfem` CLI, `native/gfem.h`, `native/gfem.wasm` and the web bundle. The CLI loads the library from its own directory. `sh native/build.sh --wasm-only` and `.\native\build.ps1 -WasmOnly` skip the native library, header and CLI.

[native/wasm-manifest.json](../../native/wasm-manifest.json) records a SHA-256 digest of the `.blood` sources, taken in sorted path order with normalized line endings, and a digest of `gfem.wasm`. Both build scripts refresh it, so commit it together with the module. `npm run check` fails when either digest is stale. `node native/wasm-manifest.js --verify` runs the same check and `--write` records the current files.

In CI the native job saves the committed module and header before rebuilding. [tests/native/test-wasm-parity.cjs](../../tests/native/test-wasm-parity.cjs) requires an identical regenerated header and export list, and compares reference outputs of both modules with a scaled tolerance of 1e-7. The module bytes may differ.

## Enhanced bricks

`gfem_build_i` and `gfem_sample_i` use the same slice order as their standard counterparts. Use both for a Hex8I solve. The CLI selects them with the `GFEM1I` and `GFEM2I` headers. The first `200*ne` entries of `g` hold ordinary shape gradients and quadrature volumes. The remaining block has 225 entries per cell. Each cell stores nine scaled Jacobian cofactors followed by a row-major 9 × 24 mode recovery matrix. Keep all of `g` for stress recovery. Rebuild it after changing material or geometry.

The formulation adds three vector modes per cell. The inverse center Jacobian and a center-to-point determinant ratio transform their gradients, giving them zero volume-weighted mean. Let `A` be the 9 × 9 internal stiffness block, `B` the coupling from the vertex displacements to the modes and `K` the ordinary brick stiffness. The condensed stiffness is `K − Bᵀ A⁻¹ B`. Mode amplitudes are `−A⁻¹ B u`. A constant thermal strain per cell leaves the ordinary thermal right-hand side unchanged. Slot 7 of each recovered sample is the Frobenius norm of the enhanced displacement gradient. Samples and energy use the enhanced strain.

Factorization of the internal block can return −4. This implementation targets linear elastic statics. An optional mass matrix uses the ordinary vertex interpolation and contains no inertia for internal modes.

## Local continuum kernel

`gfem_iso` uses five f64 slices to build or sample one isotropic cell. The caller provides the shape functions and integration rule for that type. See [the element library](../physics/ELEMENTS.md) for supported models and [the native adapter](NATIVE-ELEMENTS.md) for a Node.js interface to the shared library.

- `x` contains XYZ triples for 3–27 local nodes. Two-dimensional cells lie in a constant-Z plane. In axisymmetry X is radius and Y is axial position.
- `p=[mode,E,nu,eigenstrain,thickness]`. Modes 0, 1, 2 and 3 select 3D, plane stress, plane strain and axisymmetry without twist. Supply a positive thickness even when it does not affect volume. Axisymmetric weights include the full circumference.
- Each row of `q` starts with the reference weight, followed by `[shape,dShape/dXi,dShape/dEta,dShape/dZeta]` per local node. Zero-weight rows can request additional Jacobian checks during assembly. Negative weights are rejected.
- Modes 4, 6 and 7 apply B-bar projection to Hex8 in 3D, Quad4 in plane strain and Quad4 in axisymmetry respectively. Supply the same positive quadrature weights in assembly and recovery. The kernel uses two passes to calculate a volume-weighted mean trace and retain the pointwise deviator.
- Let `nd` be the node count times 3 for modes 0 and 4 or times 2 otherwise. With empty `u`, the output holds `nd*nd` dense row-major stiffness entries, `nd` thermal load entries and integrated volume.
- For recovery, pass `nd` node-major displacements and the integration rows of `q`. Each output row is `[xx,yy,zz,xy,yz,xz,vonMises]` in stress units. In axisymmetry ZZ denotes hoop stress. The final entry is the integrated strain energy. Output length is `7*rowCount+1`.

The kernel checks the Jacobian at supplied points only. It assumes a consistent rule, shape values and derivatives. JavaScript handles mixed-model numbering, loads and solver selection. On the banded path, `gfem_prepare` and `gfem_rhs` use the compressed active DOF count and corresponding band width.

## Sparse assembly and solution

The [Elements solver](../physics/ELEMENTS.md) forms the symbolic pattern in JavaScript. See [advanced cases](../physics/ADVANCED.md) for model inputs. The following kernels use lower triangular compressed sparse column storage in permuted free coordinates.

```text
gfem_scatter(ptr, col, offsets, ids, lower, INOUT l)
gfem_sparse_factor(ptr, col, INOUT l, OUT diag[n])
gfem_sparse_solve(ptr, col, l, INOUT rhs[n])
```

The adapter signatures are `uuuudD`, `uuDD` and `uudD`, respectively. Here `u` is a u32 slice, `d` is an f64 slice and `D` is an exclusive mutable f64 slice. All indices are zero-based.

1. Build `ptr[n+1]` for n positive, starting at zero and ending at the common length of `col` and `l`. Despite its name, `col` stores **row indices**. Column j occupies `[ptr[j], ptr[j+1])`. Each column starts with row j and continues in strictly increasing order below n. Include every symbolic fill slot. Initialize values to zero.
2. Scatter one or more batches before factoring. The increasing `offsets` array partitions `ids` into nonempty element lists from zero through `ids.length`. Each ID is a permuted free index or n for a prescribed component. Pack each symmetric element matrix into `lower` by row, including the diagonal, with d(d+1)/2 entries for d local components. Entries touching prescribed components are skipped. If two local indices map to one free ID, their off-diagonal contribution enters that diagonal twice. The caller handles prescribed offsets in the right-hand side. General affine constraints use a separate transformed assembly in JavaScript.
3. Factor the assembled symmetric positive definite matrix in place. `diag` is scratch space. The result represents A = LLᵀ. A nonfinite, nonpositive or very small pivot relative to the original diagonal can return −4. Invalid storage or missing fill returns 0. Discard partially updated values on failure.
4. Supply a finite right-hand side in the same permuted order. Forward and backward substitution overwrite it with the solution. Reuse the unchanged factor for subsequent vectors. Undo permutation and expand constraints in the caller.

Factors from `build` in [src/solver/system.js](../../src/solver/system.js) upload their band or sparse data to Wasm on the second solve and reuse it afterwards. Each runtime keeps at most four factors and 128 MiB, and evicts the least recently used. An evicted factor uploads again on its next solve. `dispose()` frees the Wasm copy immediately and is safe to repeat. Later solves start over from the JavaScript copy. Results match the copying path, which runtimes without `alloc` still use.

Mixed-model stepped and transient integration is orchestrated in JavaScript. The separate `gfem_dynamic` kernel above uses banded matrices and its own initial and boundary conditions.

## Iterative sparse solution

```text
gfem_pcg(ptr, col, a, b, OUT out[n+2], r[n], p[n], y[n])
gfem_pcgm(ptr, col, a, b, h, d, OUT out[n+2], r[n], p[n], y[n], work[size])
```

Use adapter signatures `uuddDDDD` and `uuddudDDDDD`. Both read the assembled lower CSC matrix before factorization and the reduced right-hand side. Supply separate mutable scratch slices for r, p, y and work. On success, out contains the solution followed by the iteration count and relative residual. Discard output on failure.

For `gfem_pcgm`, use the matching JavaScript builder's `pack()` result. It provides integer indices `h`, floating-point data `d` and a work size in doubles. The first word of h selects [multigrid](../../native/multigrid.blood) (1) or [Schwarz](../../native/schwarz.blood) (2). Keep the packed data paired with the original matrix and free coordinate ordering. See [PCG](../physics/PCG.md) for limits, return codes and driver details.

## Hard contact kernels

```text
gfem_contact_qp(w[n*n], g[n], settings[2], INOUT force[n], OUT stats[2])
gfem_friction(w[n*n], g[n], settings[3], INOUT force[n], OUT stats[2])
```

Both adapters use `dddDD`. Supply a finite symmetric positive semidefinite row-major compliance W in mm/N. The caller guarantees positive semidefiniteness. The residual motion is g + W force. Supply finite starting forces in N with nonnegative normal components. For frictionless contact each entry represents a normal gap and 1 ≤ n ≤ 2,048. For friction use consecutive normal, tangent 1 and tangent 2 triplets, up to 682 points. Tangential entries measure displacement increments relative to the previous equilibrium.

Settings contain positive tolerance in mm and an integer sweep limit from 1 to 1,000,000. Append a nonnegative Coulomb coefficient for `gfem_friction`. The kernels update integrated forces in place and return sweep count and maximum defect in mm in `stats`. Invalid inputs return 0, incompatible or invalid arithmetic can return −4 and sweep or work exhaustion returns −5. Each kernel caps counted work at two billion. The [Elements wrapper](../physics/ADVANCED.md) applies tighter model limits.

## Bearing and joint kernels

`gfem_bearing` takes `data=[Fx,Fy]` and cyclic Quad4 faces with normals pointing out of the solid into a complete bore. Supply a connected, regularly faceted cylinder parallel to Z with an even number of angular facets and rectangular faces. The output begins with active area, peak pressure, full bore area and a reserved zero. The next `N` entries are consistent nodal forces. The last entries are pressures in input face order. Zero load returns the bore area and zeros elsewhere. Pairing and shape checks do not certify general topology. Use only for the stated geometry.

`gfem_joint` takes the unfactored stiffness and thermal right-hand side from `gfem_build`, applied nodal forces `f` and homogeneous restraint flags `fix`. Each node contributes seven f64 entries to `a` and to the GFEM2 native input. The order is `mode ex ey kr kt kz offset`. The local basis is `(ex,ey,0)`, `(-ey,ex,0)`, `(0,0,1)`. The first vector must be a unit vector at joint nodes. Stiffnesses already include nodal surface area and have units of force per length. The offset has units of length.

| Mode | Requirements |
|---|---|
| 0, none | Write zeroes in unused slots. |
| 1, bonded elastic mount | All three stiffnesses positive, zero offset. |
| 2, unilateral spring | Positive radial stiffness, zero tangential and Z stiffnesses. Active if `ex*ux+ey*uy < offset`. |

No restraint flag may be set at a joint node. For the mobility check alone, mark all three DOFs of bonded nodes fixed in a **copy** of the flags. Unilateral springs may disengage, so check mobility without counting them as restraints. Pass the original flags to `gfem_joint`. It initializes `u` to zero and factors tangents internally. `fac` and `step` are scratch arrays. `ground` contains `N` spring forces acting on the solid followed by joint energy, iteration count and active node count. Bonded nodes count as active. Compute fixed reactions and free residuals independently with `gfem_sample` as described in [docs/physics/MECHANICS.md](../physics/MECHANICS.md).

Joint failures return 0 for invalid arguments, −4 for tangent factorization failure, −5 for numerical failure and −6 for exhaustion of the 32-update limit.

## Elements kernels added in 0.7

- `gfem_modes(K,M,V,lambda)` solves K v = λ M v for 1–256 coordinates. Supply mutable row-major f64 matrices of size n² and a length-n eigenvalue vector. K and M are positive definite, use the lower triangles and are overwritten. Each row of V is a unit-modal-mass vector matching λ = ω² at that index. Sort pairs together. Failures include −4 for stiffness, −5 for mass and −6 for numerical failure or iteration exhaustion.
- `gfem_bushing(x,axes,stiffness,out)` takes f64 slices with two XYZ points, three orthonormal local axes as rows and six positive local stiffnesses (translation XYZ then rotation XYZ). The 216 output entries hold row-major K (12 × 12) then the relative midpoint motion operator B (6 × 12).
- `gfem_sparse_multi(ptr,col,L,y)` uses the sparse Cholesky factor and overwrites y with solutions for 1–32 right-hand sides. Pack r values per pivot in factor order, at `y[i*r+j]` for pivot i and column j.

## Other kernel inputs

- Stop uses a length N vector a followed by gap and stiffness. Elastic potential is k max(a·u − gap, 0)² / 2.
- Thermal uses [conductivity,volumetric capacity] per cell, one fixed flag, initial temperature and constant power per node, [dt,theta] with theta in [0.5,1]. Output is step-major including the initial state.
- Radial uses uniform nodes including P2 midpoints and unit normalized pressure on an annulus with radii 1 and 2.
- J2 inputs are E, ν, initial yield, H, total engineering strain[6], prior plastic strain[6], prior accumulated strain. Output is stress[6], tangent[36], candidate plastic strain[6] and candidate accumulated strain. Component order throughout J2 is xx yy zz xy yz xz. Global J2 solid takes the four properties per cell and seven history entries per point. It assembles the tangent in lower band format. Only commit a converged candidate.
- Cycle takes E, initial yield, H and kinematic fraction and returns triples of stress, signed plastic strain and accumulated plastic strain. Relax takes the long-time shear modulus followed by modulus/time pairs, increasing times and engineering shear strain starting at zero. It returns shear stress.
- Neo takes E, ν and row-major F[9]. Output is energy density, P[9] and row-major tangent[81].
- Ortho takes E1,E2,E3,ν12,ν23,ν13,G12,G23,G13 and row-major orientation[9] with local axes in columns. Engineering strain order matches J2. Output is stress[6] and tangent[36].

## Pivoted reference solve

`gfem_pivot(a,b)` takes disjoint mutable f64 slices. The dense row-major matrix has n² entries and the right-hand side has n entries. Require 1 ≤ n ≤ 512. Row scaling and partial pivoting handle small general matrices. Return 1 on success with the solution in b. Return 0 for invalid input or −4 on a failed pivot or numerical error. Discard both slices after failure.
## Spatial kernels

All calls return 1 on success or 0 on invalid data or numerical failure. Discard mutable buffers after failure. Use disjoint slices. For n vertices or particles, vectors are packed xyz triples of f64, scalar fields are n f64 values, and flags and indices are u32. CSR adjacency uses n+1 offsets starting at zero. Each row spans [csr[i], csr[i+1]) in the zero-based ids array. Pass exactly csr[n] ids to consumers.

### Surface fields

- `gfem_orient(normals, csr, ids, locked, params, field)` updates unit tangents in place. Supply unit normals, one lock per vertex (nonzero pins the input direction), and params [symmetry, sweeps]. Symmetry is 4 or 6 and sweeps is an integer from 0 to 1,000,000.
- `gfem_position(x, normals, field, csr, ids, flags, params, pos)` adds positive lattice spacing as the third parameter. Initialize pos with a copy of x or reuse prior origins. Flag 0 frees the origin, 1 constrains it to the tangent line along field through x, and 2 pins it to x.

### Particle fields

Use positive params [full support radius h, particle mass, rest density, sound speed] for density and pressure. Supply unique reciprocal neighbors without self entries. For kernels with a fluid count, fluid particles precede prescribed wall samples.

- `gfem_sph_neighbors(x, params, scratch, csr, ids)` reads h from params[0]. Allocate at least 6n scratch words and enough ids for both directions of every pair closer than h. On −10 increase capacity and retry. On success trim ids to csr[n].
- `gfem_sph_density(x, csr, ids, params, rho)` includes the self contribution. `gfem_sph_pressure(x, csr, ids, params, rho, p, acc)` writes compression-only pressure and acceleration.
- `gfem_sph_project(x, csr, ids, params, rho, lambda, dx)` takes a fifth parameter for the fluid count. It writes multipliers and displacement corrections for one Jacobi iteration. Refresh neighbors and density after moving particles.
- `gfem_sph_viscosity(x, v, csr, ids, params, rho, acc)` takes fluid count and nonnegative kinematic viscosity as parameters five and six. It adds to existing acceleration.
- `gfem_sph_step(cfg, x, v, rho, p, grid, row, col, acc, prev, dtout)` uses those six parameters followed by gravity xyz, maximum time step, signed iteration count, lower center bounds xyz and upper center bounds xyz (17 values total). Use 0 for WCSPH, 1 through 20 for PBF or −1 through −20 for DFSPH. Grid, row and col use the neighbor buffer sizes. Acc and prev each take 3n doubles. One adaptive step updates x and v and writes elapsed time to dtout[0]. A maximum step of zero evaluates fields at the current positions without advancing. Only WCSPH returns physical pressure in p. Reevaluate after advancing for current densities. A return of −11 indicates a step below 1e−13. Restore the initial state before retrying a failed step, including a −10 capacity failure.
