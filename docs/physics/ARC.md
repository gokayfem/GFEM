# Arc-length continuation of solid equilibria

Run `node tests/unit/test-arc-study.js` with the local GFEM WASM build. For a standalone study use

```js
const arc = require('./src/studies/arc-study')
const rt = require('./src/solver/bridge')(require('node:fs').readFileSync('native/gfem.wasm'))
const {model, options} = arc.example()
const result = arc.run(model, options, rt)
console.table(result.summary)
console.table(result.curves['Equilibrium path'])
```

The browser API is `GFEMArc`. An optional fourth argument receives
`sample(increment, steps, getFrame)` at the unloaded origin and each accepted point.
`getFrame().U` gives displacements in input node order. The returned `U` is the final frame.

## Guided arch

The example reuses the 16 Hex8 arch from the displacement study. The four crown
nodes can move independently in Y. Each carries a reference load of −25 N along Y.
At load factor λ the total downward force is 100 λ N. The horizontal coordinate
of the equilibrium plot is the projection of displacement onto the normalized
free reference load vector, here twice the mean downward crown motion.

With 60 increments, a 1.3 mm radius and an 8 mm load scale the first sampled
peak is about 77.26 N at increment 17. The force falls to about 25 N before
recovering to 65.37 N. The signed derivative of λ changes sign twice. These are
sampled reversals, so reducing the radius helps resolve nearby extrema.
The test checks every free equilibrium equation, support balance and step
length, then compares the tangent and energy derivative with finite differences.
It also checks a compressed tetrahedron against its analytic solution.

## Inputs and method

Use up to 128 nodes and 256 Tet4 or Hex8 elements, all with
`hyperelastic: true`. Use homogeneous Cartesian supports and the default auto
solver. The model's nodal and distributed loads combine into a single fixed
reference vector P. Surface directions and areas refer to the undeformed
mesh. At least one free component must carry load. Contact, equations, gravity,
inertia, prescribed motion and other analysis histories are unsupported.

* `steps` is the number of accepted increments, from 1 to 500.
* `radius` is the requested positive chord length in mm.
* `loadScale` is the positive length in mm assigned to a unit change in λ.
  Increasing this weight reduces the load increment on stiff sections.

The unknown is x = (u, loadScale × λ), using all free displacements. The solver
assembles internal forces and the consistent tangent K using GFEM's
neo-Hookean response. It solves the bordered equations with rows
[K, −P / loadScale] and a final orientation row. The previous unit tangent
sets that row for the predictor, starting toward increasing λ. Newton corrections
use the normalized chord as the last row and impose both internal force = λ P
and ‖x − x_previous‖ = radius. A dense row-scaled pivoted solve preserves
negative stiffness and permits a singular K at a simple fold.

Acceptance requires a free residual 2-norm at most 1e−9 × max(min(1 N, |λ_previous| ‖P‖), |λ| ‖P‖)
and relative radius error at most 1e−10. Failed trials halve the radius up
to eight times. Each new increment starts at the requested radius. The accumulated
arc curve sums accepted chord lengths. The signed factor derivative is taken
with respect to the weighted arc, in inverse mm.

This is a static equilibrium trace. It can traverse unstable states and does
not predict dynamic jumps or select branches at bifurcations. A large step
can skip folds. Compare a smaller radius over a similar total length before
interpreting peaks. For large local rotations, also inspect mesh distortion.
