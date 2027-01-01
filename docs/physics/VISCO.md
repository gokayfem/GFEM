# Quasi-static generalized Maxwell solids

```js
const V = require('./src/studies/visco-study')
for (const create of [V.example, V.creep]) {
  const {model,options} = create()
  console.log(V.run(model,options).summary)
}
```

The browser API is `GFEMVisco`. Both synthetic coupons are 40 mm long with a 50 mm² section and free lateral contraction. For E = 2,000 MPa, the held 0.04 mm extension initially needs 100 N. The default two-branch response falls to 42.0715 N at 60 s. Holding 2 MPa traction instead gives 0.0400 mm instantaneous extension and 0.088045 mm at 60 s.

## Inputs and assumptions

Provide a supported static Elements mesh of ordinary 3D isotropic displacement solids. Geometry uses mm, forces N and modulus MPa. E is the **instantaneous** modulus. All applied forces, gravity and prescribed displacements step together from zero and remain fixed. Time zero is immediately after the jump. The solution neglects inertia. A time-dependent force or support history, contact, eigenstrain, nonlinear materials, mixed or enhanced formulations and general affine constraints are unsupported.

- `branches` contains 1–32 entries such as `{fraction:0.35,tau:8}`. Fractions and relaxation times in seconds must be positive. The fraction sum must leave an equilibrium spring larger than 10⁻¹⁰ of the initial stiffness.
- `duration` specifies positive seconds and `steps` specifies 1–10,000 equal output intervals. Evaluation at each time uses the analytical exponential solution. Step count controls sampling.
- `group` names a nonempty observation group and `axis` is 0, 1 or 2 for X, Y or Z. The mean is an arithmetic average over unique nodes. Reaction sums only prescribed components in this group. Monitor a restrained group for support reactions.

The entire instantaneous stiffness tensor, including bulk and shear, uses **one shared dimensionless spectrum**. Instantaneous elastic properties may vary spatially. Poisson ratios are constant in time. The method cannot represent independent volumetric and deviatoric spectra, temperature shifts, plastic flow or material-specific relaxation ratios.

## Solution and checks

The assembled elastic operator K is factored once. Solve uD for prescribed displacements alone and uF for applied forces alone with the same supports held at zero. The two fields are K-orthogonal. Proportional correspondence gives displacement uD + J(t) uF and reaction G(t) KD + RF, with KD = K uD and RF = K uF − f on prescribed coordinates. Returned U and R are final nodal arrays. History and curves include the displacement, reaction, ratios, stored energy and cumulative dissipation.

For branch fractions gᵢ and relaxation times τᵢ, define g∞ = 1 − Σgᵢ. The unit step strain response is G(t) = g∞ + Σgᵢ exp(−t/τᵢ). The unit step stress response starts at J(0) = 1. Let qᵢ denote branch elastic strain for this creep test, aᵢ = √(gᵢ/τᵢ) and wᵢ = aᵢ qᵢ. Then w(0) = a, w′ = −[diag(1/τᵢ) − aaᵀ] w and J′ = aᵀw. The Blood symmetric eigensolver diagonalizes this positive-definite branch matrix. Exponential integration gives J and each qᵢ. The solver checks g∞J + Σgᵢqᵢ = 1.

Let ED and EF be half the K quadratic forms of uD and uF. Stored energy is ED G(2t) + EF [g∞J² + Σgᵢ qᵢ²]. The ideal instantaneous jump contributes ED + EF work. Subsequent creep adds 2 EF (J − 1). Their sum less stored energy gives dissipated energy in N·mm. Numerical checks cover equilibrium, orthogonality and dissipation monotonicity to tolerance.

Run `node tests/unit/test-visco-study.js`. The [regressions](../../tests/unit/test-visco-study.js) compare the single-branch analytical displacement, reactions and dissipated energy throughout both loading protocols, then check multiple branches, repeated rates, combined loads and output sampling. These checks exercise idealized small-strain behavior. They do not establish material calibration or mesh accuracy for another geometry.
