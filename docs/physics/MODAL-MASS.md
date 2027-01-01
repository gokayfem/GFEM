# Dynamic Hex8I modal inertia

The sparse modes API can include the kinetic energy of incompatible displacement modes. The default remains `hex8iMass: 'nodal'`. Static, dense modal and transient solvers are unchanged.

```js
const m = require('./src/models/modal-example')(64)
m.elements.forEach(e => e.type = 'Hex8I')
const r = require('./src/studies/sparse-modes').run(m, {
  hex8iMass: 'dynamic', count: 18, subspace: 48
})
console.table(r.modes.map(({frequency, residual}) => ({frequency, residual})))
```

Load src/studies/modal-mass.js before src/studies/sparse-modes.js for browser use. Use affine bricks (parallelepipeds), positive density, homogeneous Cartesian restraints and no attached point masses or equations. The [sparse solver limits](SPARSE-MODES.md) still apply. Three additional unknowns per element count toward the free dimension. Each mode returns the usual nodal U plus internalShift, a flat XYZ triple per cell in input order. This triple measures the additional Gauss-point displacement relative to static recovery. Normalization and participation include the internal motion.

## Derivation

The [CalculiX enhanced shape functions](https://raw.githubusercontent.com/Dhondtguido/CalculiX/master/src/shape8hu.f) include one quadratic bubble per natural axis, each with three displacement components. At the eight two-point tensor Gauss samples, each bubble 1 − ξ² equals 2/3. With the gradient scaling in [native/hexI.blood](../../native/hexI.blood), that value becomes −√3/6. Thus a single three-vector H a describes the contribution of all nine amplitudes a to sampled displacement. H is three copies of −√3/6 times the identity, side by side.

Write A for the internal stiffness and Y for the stored static recovery map. Completing the square leaves the usual condensed stiffness on the vertices and energy ½(a + Yu)ᵀA(a + Yu) in the remaining coordinates. For a given shift z = H(a + Yu), minimizing this second term gives stiffness (H A⁻¹ Hᵀ)⁻¹ on z. The six eliminated directions have zero sampled inertia. On affine cells orthogonal Gauss signs make A block diagonal. For gradient g up to sign, the corresponding block is V[μ(g·g)I + (λ+μ)ggᵀ], with Lamé parameters λ, μ and cell volume V.

The sampled displacement is N u − H Y u + z. Integrating its squared norm with the same quadrature uses the existing consistent corner mass, its scalar row sum ρV/8 and total mass ρV. This reduction is specific to the eight-point rule. It does not exactly integrate quartic bubble products. Neither agreement with a second implementation nor a small residual proves continuum accuracy. Refine the cross section as well as the span.

## Reproduction

```sh
node tests/unit/test-modal-mass.js
node tests/unit/test-modal-mass.js PATH_TO_CCX
node tests/unit/test-sparse-modes.js
```

The first command uses checked-in frequency references and checks rotation invariance, mass, orthogonality, unsupported inputs and the unchanged default. Supplying the executable generates fresh C3D8I decks and checks the strongest unweighted translational nodal MAC against every printed mode on each mesh. The steel beam is 120 × 24 × 16 mm with one cell across each transverse direction. The comparison uses the first six modes for 4, 8, 16 and 32 cells along the span, then the first 18 modes for 64 cells.

Across 42 pairs with local CalculiX 2.24, every strongest match had the same rank, maximum absolute relative frequency discrepancy was below 4.56 × 10⁻⁷ and minimum MAC exceeded 0.9999999999999. The [previous sixth-mode discrepancy](SPARSE-MODES.md) at 64 cells is explained on this mesh by including internal inertia. The dynamic model gives 9448.428 Hz for mode six and 10593.968 Hz for mode 18. The corner-only model gave 10782.50 Hz at rank six.

Replace `PATH_TO_CCX` with the path to your local CalculiX executable. Run from the repository root.
