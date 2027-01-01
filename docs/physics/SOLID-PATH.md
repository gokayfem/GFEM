# Finite-strain solid continuation

Run `node tests/unit/test-solid-path.js` from the repository root, or pass the Wasm file as the first argument.

```js
const S = require('./src/studies/solid-path')
const {model, options} = S.example()
const result = S.run(model, options)
console.table(result.summary)
```

In the browser, use `GFEMSolidPath.run(model, options, rt, sample)` with the usual element library, nonlinear solver and Blood runtime. The optional callback receives `(motion, travel, getField)` at zero and each requested increment. Call `getField()` for the nodal displacement field `{U}`. The result includes the final U, summary, horizontal axis label and force, tangent and strain energy curves.

## Guided arch

The example uses 16 fully integrated Hex8 cells spanning 80 mm. Its centerline rises 10 mm, with a 2 mm vertical thickness and 6 mm depth. Both end faces are clamped. All four nodes at the crown move together downwards with X and Z fixed. Other sections can deform freely in three dimensions. The solid has E = 1000 MPa and ν = 0.3.

With 60 increments over 15 mm, the sampled force peaks at 77.38 N at 4.25 mm. The tangent crosses zero near 4.37 mm. The required downward force then falls to about 25 N before the tangent changes sign again near 11.75 mm. At 8 mm the tangent is −10.78 N/mm. The largest absolute free residual component is below 0.000001 N. A force-controlled test could jump across the falling branch.

These values describe this discretization. One brick through the thickness can overestimate bending stiffness. Refine the sections and span and check sensitivity to the supports before using a peak load for design.

## Model and method

- Use compressible neo-Hookean Tet4 or Hex8 cells with `hyperelastic: true`, homogeneous Cartesian supports and no applied loads. Leave Y free on the actuator nodes. The study supplies its own step history.
- Set `options.nodes` to unique zero-based actuator node indices, `travel` to positive downward motion in mm and `steps` to 2–1000 equal increments. Limits are 1000 nodes and 512 cells, subject to the nonlinear solver's history and work budgets.
- The nonlinear solver carries forward equilibrated displacements and uses Newton corrections with line search and automatic cutbacks. Each integration point uses Blood's `gfem_neo` potential, first Piola stress and consistent tangent. Downward force is the negative sum of actuator Y reactions.
- For the tangent, prescribe a unit downward increment on the actuator and solve the linearized equilibrium equations at the converged configuration. Summing the resulting downward reaction increments gives dP/dx with all free coordinates relaxed. Reported zeros use linear interpolation between samples. Reduce the interval to resolve closely spaced extrema.
- Displacement control can trace decreasing force while motion stays monotone and the restrained free stiffness remains positive definite. Snap-back in that motion, branch switching, dynamic jumps and loss of free-coordinate stability lie outside this method.

The tests independently assemble nodal forces in mesh order, check support balance and free equilibrium, compare energy and load derivatives with the computed force and tangent, repeat with sparse factorization and larger increments, and verify homogeneous Tet4 compression analytically.
