# Stability studies

Use the bundled examples or run with Node from the repository root.

```js
const S = require('./src/studies/stability-study')
for (const {model,options} of [S.example(), S.column()]) {
  const r = S.run(model, options)
  console.log(r.summary)
}
```

The browser global is `GFEMStability`. Inputs follow Elements conventions in mm, N, MPa and radians. The optional third argument supplies the runtime. Each result contains a summary, named curves of [x,y] pairs, an abscissa label and six components per node in U. These studies require global, homogeneous supports and initially unstressed elastic members. They exclude gravity, equations, contact, other analysis histories and eigenstrain. Both paths accept at most 256 nodes and 256 members.

## Snap-through under prescribed travel

`example()` supplies a pin-jointed shallow truss and `{method:"path",node:1,travel:21,steps:210}`. The node index is zero-based. Keep the Y component free there and fix Z at every node. Supply coplanar XY Truss2 bars, explicit E and area, and no applied loads. The control moves downward by travel in 2–500 equal increments. U is the final displacement.

Each bar carries axial force EA(l/L − 1) along its current direction, using original length L and current length l. The consistent tangent includes direction change. At each imposed travel the solver equilibrates up to 60 other free coordinates by Newton iterations with residual backtracking. Those coordinates must retain positive definite stiffness. The control tangent is the Schur complement after releasing the free coordinates.

For the symmetric example the analytical downward force is 2 EA y (1/l − 1/L), where y is 10 mm minus downward travel and l² = 100² + y². The initial limit occurs at 4.23607 mm. The default discretization estimates 4.23627 mm by linear interpolation of the tangent zero. Sampled force reaches 266.75 N, passes zero in the flat position, reverses and becomes positive again after inversion. Refine the steps to locate extrema. This is a quasi-static equilibrium path including a negative-slope branch. It does not simulate dynamic snapping, detect alternate bifurcation branches or traverse snap-back in the control displacement. The post-limit path assumes elastic bars throughout, without individual bar buckling or collision.

## Linearized buckling

`column()` uses `{method:"buckling",modes:3}`. Supply a constrained XY Frame2 model with a proportional nodal reference load pattern and 1–120 free coordinates. The static reference solution gives each member's axial force. A cubic Hermite slope integral weighted by compression assembles G. The solver factors elastic K, diagonalizes the symmetric matrix L⁻¹ G L⁻ᵀ for K = L Lᵀ and returns the smallest positive multipliers λ in K q = λ G q. Request 1–12 modes. Each entry in modes contains multiplier, relative residual and U. The first mode also appears at the top level. Mode displacements are normalized by the largest nodal translation, or largest rotation for rotation-only modes. Their amplitude and sign have no physical significance.

The pinned column is 1000 mm long with E = 210000 MPa, in-plane width 10 mm and depth 20 mm. Thus I = 20 × 10³ / 12 mm⁴. Euler gives π² EI / L² = 3454.36 N. Twelve members predict 3.454384 times the reference compression of 1000 N. Refine members and check other modes. This model neglects finite prebuckling deformation, follower forces, imperfections and out-of-plane failure. It does not predict collapse strength or continue a frame beyond bifurcation.

Run `node tests/unit/test-stability-study.js` for analytical force, energy and tangent checks, asymmetric truss equilibrium, pinned and cantilever Euler loads, modal shapes, rotated columns, load scaling and invalid cases.
