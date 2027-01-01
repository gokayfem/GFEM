# Solid eigenbuckling

Use the browser global `GFEMSolidBuckling` or the Node module. The example clamps a 120 × 16 × 10 mm steel column and distributes 1000 N of axial compression over its tip.

```js
const study = require('./src/studies/solid-buckling')
const {model, options} = study.quadratic()
const result = study.run(model, options)
console.log(result.summary, result.modes[0].multiplier)
```

The optional third argument is a GFEM runtime. Request 1–12 modes with `options.modes` (default 1). Each positive multiplier scales **all** reference loads together. The six fully integrated Hex20 bricks in `quadratic()` have 80 nodes and 216 free coordinates. The clamp and tip each include all eight face nodes. The first three multipliers are 48.89, 123.53 and 428.27, so the first predicted load is 48.89 kN. The original `example()` uses 16 linear Hex8 bricks and gives 68.09 kN. Both use E = 210,000 MPa and ν = 0.3. Each mode contains its multiplier, relative residual and nodal shape U, scaled to unit maximum nodal translation. Shape sign is arbitrary. The top-level U shows the first mode. Shape amplitudes do not predict physical displacement.

## Assumptions and method

- Use small, fully integrated isotropic Hex8 or Hex20 models in solid mode with homogeneous Cartesian supports, no eigenstrain and 1–256 free coordinates. Limits are 1000 nodes and 512 elements.
- Nodal loads, face forces, tractions and pressures are dead loads evaluated on the original geometry. No follower stiffness, preload history, material yielding, imperfections or postbuckling response is included.
- Solve K u = f at reference factor one. At each Gauss point (8 for Hex8 and 27 for Hex20) recover the tension-positive Cauchy stress σ from the linear solution. Assemble each block Gᵢⱼ as the negative integral of (∇Nᵢ)ᵀ σ ∇Nⱼ times the 3 × 3 identity. Compression therefore contributes positively to G.
- Solve (G + s K) q = (μ + s) K q with a positive shift increased until the left matrix admits Cholesky factorization. Retain positive inverse factors μ above a relative noise cutoff of 1e-10 of the shifted spectral scale. Return λ = 1/μ in increasing order. Require ‖Kq − λGq‖ / (‖Kq‖ + λ‖Gq‖) below 1e-7. Insufficient positive factors produce an error.

## Verification and mesh sensitivity

Run `node tests/unit/test-solid-buckling.js` with the existing GFEM runtime. A laterally constrained column with zero Poisson ratio has the exact lowest factor EA/P = 33,600. The suite also checks reversal to tension, reference load scaling and invariance under a 3D rotation.

For a separate bending check with ν = 0, the clamped-free Euler estimate π²EI/(4L²) is 47.98 kN. All meshes below use one element across each section dimension.

| Brick | Elements along length | First load (kN) | Difference from Euler |
| --- | ---: | ---: | ---: |
| Hex8 | 8 | 101.84 | +112.27% |
| Hex8 | 16 | 61.26 | +27.68% |
| Hex20 | 6 | 47.85 | −0.26% |

Fully integrated linear bricks suffer shear locking in bending. Quadratic interpolation reduces that error here. Euler theory neglects shear flexibility, so exact agreement with the 3D model is not expected. Check mesh convergence and the validity of linear elastic assumptions before interpreting any factor as a critical load.
