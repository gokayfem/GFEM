# Automatic convergence checks

Run `node tests/unit/test-convergence-study.js` to exercise both studies. The JavaScript API is `GFEMConvergence` in the browser. The optional third argument to run is the existing GFEM runtime.

```js
const study = require('./src/studies/convergence-study')
for (const {model,options} of [study.example(),study.spatial()]) {
  const {summary,reason} = study.run(model, options)
  console.log(summary)
  if (!summary.converged) console.log(reason)
}
```

Each level reruns the [Elements solver](../../src/mechanics/elements.js) from the same physical initial data. Inputs remain unchanged. The convergence study selects the stopping level automatically, with uniform refinement across the full duration or mesh. Project also offers [local Tet4 refinement](#local-tet4-refinement) for structural studies.

| Option | Time example | Space example |
| --- | --- | --- |
| kind | time | space |
| tolerance, fractional | 0.005 | 0.03 |
| maxLevels, including initial solve | 7 | 4 |

## Stopping rule

Require at least three completed solves. Let Δ be the absolute change defined below and S the larger monitored amplitude of the last two levels. Relative change is Δ/S, defined as zero for zero response. The observed order is log₂(previous Δ / current Δ). For positive resolved order p, the estimated finest-level relative error is (Δ/S)/(2ᵖ − 1). Require both the direct change and the estimate to meet tolerance. If both differences are within 10⁻¹¹ S, use the measured change as the estimate and leave the order undefined. An unresolved or nondecreasing sequence with no estimate cannot pass. An estimate is conditional on asymptotic behavior and cannot prove accuracy.

The summary reports fractions. The change curve displays percent. A level limit or anticipated refinement budget exhaustion returns `summary.converged = false` and a top-level reason alongside the last solution metrics. Early stops can lack an order or estimate. Invalid models and numerical failures propagate as errors. Always inspect the flag before accepting the last result.

## Time refinement

Starting from an Elements transient case, halve dt and insert midpoint values into the common load history and each independent load history. Preserve the original knots, total time, damping and initial state. Support factors must be constant because interpolating arbitrary prescribed displacement samples can change initial velocity and acceleration. The study does not infer loads between supplied samples beyond piecewise linear interpolation.

The monitored amplitude is the largest absolute translation component across nodes and times. Δ is the largest componentwise translation discrepancy at any new or old sample, comparing the fine history with the piecewise linear coarse history. This catches phase errors that a peak-only comparison can miss. Rotations, stresses, reactions and accelerations need separate checks. An unexcited translation channel can agree exactly without testing other quantities. U contains the final XYZ translations in mm on the original nodes. The horizontal axis counts time intervals. The [transient history limits](../../src/solver/transient.js) apply.

The default truss receives a 10 N triangular pulse. Its single free DOF has stiffness EA/L and consistent mass ρAL/3. The exact response at 2 ms is −0.106351 mm by superposition of three ramp responses. The adaptive solve gave −0.106477 mm after five levels, 640 intervals, dt = 3.125 µs. Relative change was 0.395%, estimated error 0.132%, observed order 1.994.

## Space refinement

Use a conforming static Hex8 mesh with full integration, no prestrain, homogeneous face-group supports and distributed traction, pressure or total force. Groups must contain complete exterior quadrilateral faces. Each brick becomes eight trilinear children. Shared edge and face centers are keyed by parent node IDs, so adjacent cells share new nodes and coincident disconnected bodies remain distinct. Each boundary group inherits four subfaces per parent face. Original material assignments and distributed load definitions remain in effect. Limits are 4,096 bricks and 12,000 nodes, subject to solver capacity.

The monitored quantity is total strain energy in N mm. Δ is the absolute difference in energy. The horizontal axis counts elements. Spatial refinement omits U because refined node numbering differs. Energy convergence alone gives no guarantee for point stresses, especially near singularities.

The example end traction varies linearly through a 20 mm cube. For ν = 0 the exact bending energy is EIκ²L/2 = 2333.333 N mm. Meshes with 1, 8, 64 and 512 elements gave 1555.556, 2074.074, 2263.021 and 2315.302 N mm. The last value is 0.773% below the exact energy. Relative change was 2.258%, estimated error 0.864%, observed order 1.854. The regression also checks exact uniform tension, independent load interpolation, stricter tolerances, history limits and input preservation.

## Local Tet4 refinement

In **Project**, run **Adaptive refinement · Tet4 cantilever**. In the structural results, choose **Stress jump** or **Peak stress**, set the marked fraction and select **Preview**. Check the affected cells and new mesh size, then choose **Apply to copy**. Run the new study and compare tip displacement, strain energy and force balance with the original. Repeat as needed. Peak stress near a clamp or sharp corner can keep rising as the mesh gets finer.

The [JavaScript refiner](../../src/mesh/stress-refine.js) ranks each tetrahedron by its von Mises stress or its largest absolute difference in von Mises stress across an interior face. The default fraction marks the top 20%, rounded up. Each marked cell contributes its longest edge. Splitting each selected edge in every incident tetrahedron keeps faces conforming and can affect unmarked neighbors. Children inherit material assignments and exterior face groups. Both rankings are heuristic. Neither supplies an error bound or a stopping tolerance.

Use an independent, conforming, positive-volume Tet4 mesh with a closed manifold boundary, isotropic linear elasticity, Cartesian face-group restraints and uniform group pressure, traction or total force. Use part defaults with no saved load cases, linked fields, geometry records or pressure maps. Contact, equations, body loads and time or load histories are excluded. The refined model must fit within 12,000 nodes and 10,000 elements. Solver limits also apply.

Run `node tests/unit/test-stress-refine.js` and `node tests/unit/test-refine-loads.js` to check mesh and load transfer.
