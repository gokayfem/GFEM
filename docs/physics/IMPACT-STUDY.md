# Sliding impact of free tetrahedral solids

Run `node tests/unit/test-impact-study.js` at the repository root. The study needs no DOM.

```js
const impact = require('./src/studies/impact-study')
const {model,options} = impact.example()
// Optional dimensionless Coulomb coefficient
// options.friction = .25
// Optional inward follower pressure in MPa
// model.loads.push({kind:'pressure',group:'Crown',value:.01})
const result = impact.run(model,options)
console.log(result.summary)
```

The browser entry point is `GFEMImpact`. Pass the GFEM runtime as the third argument to evaluate [Blood neo-Hookean stress](../../native/neo.blood). Without it, JavaScript evaluates the same logarithmic volumetric energy and first Piola stress. The example is an Elements mesh with two unconstrained bodies. The unit step descriptor allows Elements inspection. The static solver cannot determine rigid-body motion. Save the options alongside the mesh to retain initial velocities and contact.

## Pause, save and resume

In Project, set **Pause at step** to a positive integer such as 55 and run. When the study pauses, choose **Attach checkpoint** and **Save project**. Run again to continue, including after reopening that saved project. Attaching sets the pause step back to zero. Use **Clear checkpoint** before changing the inputs or starting over. Cancelling a running worker discards that attempt. A checkpoint is created only after completing a requested step before the end time.

```js
const {model,options} = require('./src/studies/impact-study').example()
const {run} = require('./src/studies/impact-study')
model.loads.push({kind:'pressure',group:'Crown',value:.01})
options.friction = .25
const part = run(model,{...options,pauseAfter:55})
if (part.summary.paused) {
  const restart = JSON.parse(JSON.stringify(part.checkpoint))
  const complete = run(model,{...options,restart,pauseAfter:0})
  console.log(complete.summary.elapsed, complete.summary.frictionLoss)
}
```

The pause step is an absolute completed-step number from 1 to 20,000. A second pause must be later than the saved step. Omit pauseAfter or set it to zero to run through the original duration. A request past the end completes normally. The cumulative work and step limits still apply. The summary reports elapsed seconds, cumulative steps and a paused flag. Scalar curves retain the full run. Field playback after a restart begins at the saved position and includes only the resumed segment.

The versioned JSON checkpoint stores current positions and velocities, compensated time, cumulative impulses, energy and momentum balances, extrema and curve history. It contains the input revision and a checksum to detect accidental edits. This check does not authenticate a file. Preserve the exact model and options except for pauseAfter and restart. Use the same solver build and backend. The solver recomputes the active facets and forces at the saved position without advancing time. The checkpoint contains no nested previous checkpoint. Long histories can exceed browser storage limits, so save a project file to retain them.

The regression serializes checkpoints during sliding at steps 55 and 80 under 0.01 MPa follower pressure and friction coefficient 0.25. For both JavaScript and Blood the resumed final U, V, summary and every scalar history matched the uninterrupted result exactly. It also tests rejection of changed model, friction, backend, step, velocity and checkpoint version.

## Physical model

The 2 mm cube moves at 18 m/s along X and −1.4 m/s along Z toward a 10 × 4 × 2 mm block across a 0.1 mm gap. Both bodies have E = 5 MPa, ν = 0.25 and density 10⁻⁹ tonne/mm³. These are illustrative inputs. Each constant-gradient Tet4 contributes one quarter of its reference mass to each node.

For each unique slave surface node, find the nearest orthogonal projection inside a current master triangle. Master surfaces with more than 16 triangles use a bounding-volume hierarchy that is built on the reference mesh and refitted after every drift. It prunes by box distance and by the spread of face normals and returns the same projection as an exhaustive search, including ties. The owner tetrahedron defines the outward normal, independently of the group ordering. A negative signed gap g produces normal force −kg, where k is the per-node penalty in N/mm. The opposite force is distributed to the face nodes using projection barycentric coordinates. This conserves force and moment. A single face wins ties. Contact opens at zero gap. The default penalty is 25 N/mm. Pressure in model.loads is constant per unit current area and points inward. Recompute both face normals and areas after every drift.

Velocity Verlet limits each step to maxDt and 0.7 divided by the square root of the summed stiffness frequency estimates. The material estimate takes the maximum over elements of 4 Σ|∇N|² times a stress tangent norm bound divided by density. The bound is μ + (λ + |λ ln J − μ|) ‖F⁻ᵀ‖² using the Frobenius norm. The frozen normal penalty estimate uses k times the largest inverse slave mass plus k times the number of slave nodes, capped at 8, times the largest inverse target mass. When a pair has more than 8 slave nodes, each active contact also adds k (1/m + Σ wⱼ²/mⱼ) to its slave node and three master nodes, and the estimate becomes the larger of the frozen value and the largest nodal sum. The step therefore depends on how many contacts load one master node. Velocity and acceleration each limit drift to 5% of the smallest reference altitude. The implementation rejects inversion and penetration reaching one quarter of that altitude. These limits do not guarantee nonlinear stability, particularly under large follower loads.

The work budget allows 10⁷ units over at most 20,000 steps. Each step costs one unit per element and pressure face, plus a search estimate per pair of one unit per master triangle and 8 + 2⌈log₂(triangles + 1)⌉ per slave node, never more than the exhaustive count.

## Coulomb friction and pressure work

Set options.friction between 0 and 2. The default is zero. Before and after each conservative step, each active contact takes one tangential impulse over half a step. Let s be tangential relative speed and D the inverse slave mass plus the sum of squared interpolation weights divided by their respective target masses. The impulse magnitude is the smaller of μ times the half-step normal impulse and s/D. This minimizes pair kinetic energy within the Coulomb disk. The loss for magnitude I is I(s − DI/2). The scalar sum of impulse magnitudes is frictionImpulse in N·s. The accumulated loss is frictionLoss in N mm.

Normal reactions use the triangle projection. For friction, evaluate the velocity of the owning tetrahedron at the penetrating slave position. Distribute the opposite tangential impulse by the same four affine weights. Both impulses then act at one spatial point and avoid the spurious couple that a finite normal separation would generate. Weights can extrapolate locally near a triangle edge. Multiple contacts are processed sequentially, so the method does not enforce simultaneous sticking or retain tangential spring history. Check order and step sensitivity when sliding is slow.

A pressure of 1 MPa exerts 1 N per mm² of current area. Each face vertex receives one third of the resultant. The accumulated pressureWork in N mm uses the average of the endpoint force vectors dotted with nodal travel. Energy residual includes the change in kinetic, elastic and penalty energies, plus friction loss, minus pressure work.

## Results and checks

Velocity is in mm/s and duration and maxDt are in seconds. U and V are final node triples in mm and mm/s. Curves use seconds. The summary reports peak summed normal force in N, its scalar impulse in N·s, maximum overlap in mm, active face changes, minimum volume ratio, step count and minimum step in seconds. Maximum linear and angular momentum residuals in N·s and N·mm·s include pressure impulse. Energy error divides the absolute work-corrected change by the larger magnitude of initial energy or accumulated work, with a 10⁻¹⁴ N mm floor.

The 220 µs example took 164 steps and made five active facet changes. Peak force was 0.732 N, peak overlap 0.00993 mm and maximum relative energy error 1.75 × 10⁻⁵. Limiting the step to 0.5 µs gave 0.7322 N and 2.30 × 10⁻⁶ relative error. [Tests](../../tests/unit/test-impact-study.js) compare Blood and JavaScript displacements, check rebound, free translation and conservation, and compare one-step pressure impulse with the analytical rotated area vector. [Scaling tests](../../tests/unit/test-impact-scaling.js) run a 1,200-cell contact case and compare a sliding 300-cell case with results from the exhaustive search.

At μ = 0.25 with 0.01 MPa inward pressure on Crown, the example dissipated 0.100134 N mm and received 0.002055 N mm of pressure work. The maximum relative energy residual decreased from 2.34 × 10⁻⁵ to 4.64 × 10⁻⁶ at 0.5 µs. Tests require less than 1% change in loss under this refinement, linear momentum residual below 10⁻¹⁴ N·s and angular residual below 10⁻¹³ N·mm·s. Separate checks cover the sliding cap, slow relative motion, nondecreasing loss and pressure work for a rotating, stretching triangle.

Use one surface pair on separate, initially clear bodies. There is no edge or vertex search, swept detection, self-contact, damage, damping or prescribed motion. Nodes may escape near open edges or sharp folds. The per-node penalty depends on mesh density. Refine space, penalty and time together before interpreting stresses or forces. The example checks numerical consistency only.
