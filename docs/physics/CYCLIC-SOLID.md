# Reversed loading of J2 solids

Open the cyclic solid study or run `node tests/unit/test-cyclic-solid.js`. The example uses four Hex8 cells, a 40 mm gauge length and a 24 mm² section. Symmetry supports allow lateral contraction. The actuator travels from zero through +0.24, −0.24, +0.24 and 0 mm. Each leg uses 24 equal increments. The material parameters are illustrative.

The horizontal axis counts accepted output increments. Pair force with displacement at the same index to trace the hysteresis loop. Positive force is the external force needed to hold the driven nodes in the positive axis direction. Returning to zero displacement leaves a reaction of about −6565 N, with 5778 N·mm dissipated. This is a constrained return, so the specimen still carries stress. The maximum free residual is the largest absolute unbalanced nodal force on any unconstrained component.

## Inputs

Use `GFEMCyclicSolid.example()` to obtain `{model,options}`, then call `GFEMCyclicSolid.run(model,options,rt,sample)`. In Node, load the module with `require('./src/studies/cyclic-solid')`. The optional callback receives the increment index, last index and a function returning the nodal displacement field as `{U}`.

- Set `options.axis` to 0, 1 or 2 for x, y or z. Supply unique zero-based actuator node IDs in `options.nodes`.
- Set `options.turns` to at least two absolute displacement targets in mm. Choose a positive integer `increments` per leg, up to 1000 total increments. The solver can subdivide difficult increments internally.
- Use Tet4 or Hex8 cells with J2 materials and homogeneous Cartesian supports. The actuator supplies all loads. The study excludes gravity, inertia, multipoint equations, contact, imported step histories and transient or modal analysis. Limits are 1000 nodes and 512 elements, subject to the nonlinear solver's work limits.
- Specify `props.plastic` as `{"yield":250,"H":2000,"C":18000}` with stresses and moduli in MPa. H expands the yield surface and C translates its center. Both are nonnegative. Omit C for purely isotropic hardening. C is also available through the regular Elements displacement solid path.

## Constitutive update

The Blood point kernel `gfem_j2` accepts its original 17 doubles plus an optional final C. The output layout stays unchanged. The separate batched `gfem_j2solid` kernel retains its four-property isotropic contract. The study assembles every quadrature response through `src/mechanics/advanced-solids.js` and uses the existing Newton, line search and cutback controller.

For small strains and linear Prager hardening from a virgin state, the backstress tensor is X = (2C/3) εᵖ. The six plastic strains and accumulated equivalent plastic strain p suffice for restart. Tensor products here use tensor shear, while the kernel stores engineering shear strains.

Let q be the von Mises magnitude of the trial deviator minus the committed X. The consistency increment is max(0, q − yield − H p) / (3G + H + C). The return follows this relative deviator. The tangent differentiates the stress update with committed history held fixed. Only accepted substeps advance history.

Stored energy integrates elastic energy plus H p²/2 and X:εᵖ/2. Dissipated work integrates yield × p over reference volume. Each output uses the converged state even after cutbacks. The test checks the uniaxial solution at every increment, compares reverse yielding at equal monotonic tangent and checks the full multiaxial tangent by central differences.

This model assumes small rotations and strains, rate independence and linear hardening. It does not model fatigue damage or saturation.
