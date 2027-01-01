# Advanced Elements JSON

Use [Elements](ELEMENTS.md) for mesh connectivity, boundary groups and basic loads. All examples below use mm, N, MPa, seconds, tonnes and radians unless indicated. Node and component indices start at zero. Component order is `[ux,uy,uz,rx,ry,rz]`. In support `values`, zero fixes a component and `null` leaves it free.

## Natural frequencies

Choose **Elements → Cantilever · natural frequencies** or run the same example in Node.

```js
const m = require('./src/models/modal-example')()
m.modal = {count: 6}
const r = require('./src/mechanics/elements').solve(m)
console.table(r.modal.modes.map(({frequency, residual}) => ({frequency, residual})))
```

Request 1–32 modes and at most the number of free coordinates after constraint elimination. The dense solver supports up to 256 free coordinates. Use automatic solver selection, linear elastic behavior, zero prescribed motion, homogeneous equations and zero eigenstrain. Omit loads, gravity, obstacles, steps and transient settings. Restrain rigid motions and supply inertia so both reduced stiffness and mass are positive definite.

`modal.modes` lists ascending frequencies in Hz, `omega` in rad/s, `eigenvalue` (ω²), mass-normalized nodal `U`, relative residual and XYZ `effectiveMass` in tonnes. Compare each component with `modal.totalMass` for uniform base translation. Top-level `U` holds the first mode. Modal coefficients have arbitrary sign and do not predict forced amplitudes. See the [0.7 comparisons](../reports/CHECKS-0.7.md).

## Run a dynamic press

From the repository root, run these commands in Node. The first two lines produce a complete JSON case for the Elements editor.

```js
const model = require('./src/models/driven-example')(100)
require('node:fs').writeFileSync('press.json', JSON.stringify(model, null, 2))
const result = require('./src/mechanics/elements').solve(model)
console.log(result.transient.frames.at(-1).time, result.transient.maxRelativeEnergyResidual)
console.log(result.results[0].dissipation, result.results[0].contact[0])
```

A cosine ramp drives the top of a 10 mm Hex8 block down 0.05 mm in 50 µs. The load factors are zero. The prescribed motion drives yielding against a fixed plane. Repeat with 200 intervals and compare the reaction history, plastic work and penetration. This one-element case illustrates coupling and cannot resolve local stress gradients.

## Properties and solid laws

The solver starts with model `props`, overlays `materials[name]` when the element specifies `"material":"name"`, then overlays element `props`. Each key replaces its entire previous value. For example, an override of `plastic` must include both fields. Each property object is validated separately. Put specialized laws on the intended elements or named materials so other types do not inherit them. Unknown property names fail validation.

Isotropic solids use positive `E`, `-1 < nu < 0.5` (default 0.3) and optional uniform free normal strain `eigen` (default zero). Set at most one of the next three properties on a standard 3D displacement solid. They exclude Hex8I, `bbar:true` and `mixed:true`. Plasticity and hyperelasticity require zero eigenstrain and either `steps` or `transient`.

| Property in `props` | Meaning |
| --- | --- |
| `"plastic":{"yield":250,"H":2000}` | Small-strain J2 radial return with linear isotropic hardening. Both stresses are in MPa. The yield surface is σᵥₘ = yield + H p for equivalent plastic strain p. Supply yield > 0 and H ≥ 0. H = 0 gives perfect plasticity. Stored hardening energy density is H p²/2 and cumulative dissipation density is yield × p. |
| `"hyperelastic":true` | Compressible neo-Hookean elasticity. With F = I + ∇u, J = det F > 0, μ = E/[2(1+ν)] and λ = 2μν/(1−2ν), reference energy density is μ(tr(FᵀF)−3)/2 − μ ln J + λ(ln J)²/2. Samples report Cauchy stress. Loads use reference geometry. |
| `"orthotropic":[135000,10000,10000,0.28,0.4,0.28,5000,3500,5000,0,-1,0,1,0,0,0,0,1]` | Small-strain linear elasticity. Supply E1, E2, E3, ν12, ν23, ν13, G12, G23, G13 followed by a row-major 3×3 matrix whose **columns** are right-handed orthonormal material axes in global coordinates. Here axis 1 points along +Y. Moduli must be positive and compliance positive definite, with νji = νij Ej/Ei. Scalar eigenstrain is supported. |

Solid stress samples use global `[xx,yy,zz,xy,yz,xz,von Mises]`. For orthotropic materials von Mises summarizes stress. Assess directional failure separately.

### Mixed pressure

Use `"mixed":true` only on linear isotropic Hex27 without B-bar. The solver condenses four independent pressure coefficients per cell. For parent coordinates (r,s,z), `results[i].pressure` gives [a,b,c,d] in p = a + br + cs + dz, positive in compression. This is the volume-weighted projection of K(3 eigen − div u), with K = E/[3(1−2ν)]. Volume change is constrained weakly. Keep K finite. Conditioning can deteriorate near ν = 0.5 and warped cells introduce quadrature error.

## Histories

Choose one top-level history object. Omit both for single-step linear statics. Both histories scale gravity and common loads by each absolute `factors` entry. Eigenstrain stays constant. A separate `supportFactors` array scales all prescribed values and affine equation offsets and must match the factor count.

**Two loads** illustrates independent histories. Optional `loadFactors` contains one entry per load in model order. Each entry is either `null` for common scaling or one finite absolute multiplier per frame. For example, `"factors":[0,1,1],"loadFactors":[null,[0,0,-1]]` holds the first load at full scale while applying the second in its negative direction. Limits are one million independent samples, one million assembled pattern entries and 100 million independent entry-frame pairs.

### Stepped equilibrium and restart

```json
{"steps":{"factors":[0.5,1,0.5,0],"maxIterations":30,"maxCuts":8}}
```

For Newton stepping, start from zero load and motion unless restarting. Supply 1–10,001 finite targets. Here `supportFactors` defaults to `factors`. Newton iterations use backtracking and can bisect a failed increment. The example shows the default iteration limit (1–100) and maximum bisection depth (0–16). Only accepted substeps advance history. After the global residual test passes, equations whose forces are far below the global scale, including those driven only by supports, receive further Newton corrections against a local tolerance. If these corrections stall, the solver keeps the best globally converged state. Each requested target produces one `steps.frames` entry with U, R, factors, residual and iteration statistics.

Resume by passing the entire unmodified `steps.checkpoint` as `steps.restart` with **new absolute targets**. Keep the model outside `steps`, `maxIterations` and `maxCuts` unchanged. The solver checks identity, checksum, prescriptions and equilibrium. Only Newton stepping supports restart. Hard contact accepts only `factors`, `supportFactors` and `loadFactors` in `steps`.

```js
const {solve} = require('./src/mechanics/elements')
const coupon = require('./src/models/advanced-examples').j2
const first = solve({...coupon, steps:{factors:[0.5,1]}})
const unloading = solve({...coupon, steps:{restart:first.steps.checkpoint, factors:[0.5,0]}})
```

### Transient response

```json
{"transient":{"dt":0.00001,"factors":[0,1,0,0],"alpha":0,"beta":0}}
```

Supply positive `dt` and 2–10,001 samples **including time zero**. Frame j occurs at j dt. Here `supportFactors` defaults to all ones. For a moving support, sample a smooth displacement history. Initial support acceleration uses the first second difference divided by dt² (zero for two samples). Default support velocity uses the first forward difference divided by dt minus half that acceleration times dt. If the first two support factors are equal, the support starts from rest with zero velocity and acceleration. Optional `supportRate` sets the initial rate of change of the support factor per second and requires `supportFactors`. The initial acceleration then follows from that rate and the first interval.

Optional `displacement` and `velocity` each require one six-number row per node. Inactive entries must be zero and initial prescribed displacement must match the first support sample. With equations or local axes, initial displacement and velocity must satisfy the constraints at the initial support factor and its initial rate. Independent components default to rest at zero displacement. The solver computes initial free acceleration from equilibrium.

Average-acceleration Newmark uses γ = 1/2 and β = 1/4. Nonnegative Rayleigh inputs give C = αM + βK₀ with the initial tangent frozen for damping. Both default to zero. Nonlinear steps use at most 30 Newton updates with backtracking, followed by the soft-equation refinement described for stepped equilibrium. Reduce dt and resample the history if convergence fails.

Inspect `transient.frames` for U, V, A, R and residual. The energy residual equals the change in kinetic plus strain energy, plus dissipation, minus work. Work includes prescribed reactions and constant equivalent eigenstrain loads. Nonlinear frames separate damping loss and material loss since initialization. Check `maxRelativeEnergyResidual` under time refinement. Top-level element results describe the final frame.

In a Project structural study, **Peak translation** is the largest nodal translation over all solved frames of a stepped or transient history. Transient studies also report **Relative energy residual**, the largest absolute energy residual divided by the largest energy reached in the run. Above 1% the result carries a `warning`.

All histories allow 200,000 node-frame pairs. Newton and transient analyses allow 100 million local matrix entries summed over requested frames. Nonlinear evaluations are limited to 100,000 and 500 million accumulated local matrix entries. Reduced static tangents and effective dynamic systems must remain positive definite.

## Mass, gravity and viscosity

```json
{"gravity":[0,0,-9806.65],"inertia":[{"node":3,"mass":0.001,"rotary":[1,1,2]}]}
```

For gravity, modal or transient analysis, specify nonnegative `rho` in tonne/mm³ on every element with distributed mass. For example, 2700 kg/m³ becomes 2.7e−9 tonne/mm³. Springs and Bushing2 are massless. Gravity adds M g including point masses. Each nonzero acceleration direction must be active at every node.

Optional `inertia` requires gravity, modal or transient analysis. Supply 1–12,000 entries with a node and either or both of nonnegative scalar mass and three global diagonal rotary inertias in tonne·mm². Contributions add. Mass applies to each active translation. Nonzero rotary values require active rotations. Transient and modal models need positive definite mass on free coordinates. Shell drilling has no intrinsic inertia, so restrain unsupported drilling modes or supply physically justified inertia.

Positive `viscosity` in N·s/mm applies only to transient Spring2 and Ground1. It adds (viscosity/k) K₀ to element damping. A linear spring therefore adds viscosity times axial velocity. Use a separate linear spring for damping alongside a nonlinear axial interface.

## Equations and local supports

Static, stepped and transient cases support affine elimination u = u₀ + Tq. The optional small multiplier solver is restricted to single-step statics. Check equilibrium through Tᵀ times the force imbalance. Reported R includes constraint forces on participating components. Use active components throughout.

| Entry in `equations` | Constraint |
| --- | --- |
| `{"kind":"linear","terms":[[1,0,1],[2,1,-2]],"value":0.1}` | Each term is [node, component, coefficient]. The weighted sum equals `value` (default zero). This example sets ux₁ − 2uy₂ = 0.1. |
| `{"kind":"tie","master":3,"slave":4}` | Match every active slave component to the corresponding master component. |
| `{"kind":"rigid","master":3,"slave":4}` | Match active rotations and set uₛ = uₘ + θₘ × (Xₛ − Xₘ) for small rotations. The master needs all referenced components. |

Use distinct master and slave nodes. Limits are 50,000 equations and 100,000 terms per linear row, subject to projection and storage budgets. For a local support, supply `basis` as three orthonormal global direction **rows**. The first three `values` project translation onto those rows and the last three project rotation.

## Rigid obstacles

```json
{"obstacles":[{"kind":"plane","group":"Floor","origin":[0,0,0],"normal":[0,0,1],"penalty":28000}]}
```

Use 1–100 fixed obstacles with stepped or transient analysis. Select distinct complete exterior faces of linear 3D solids or small-strain J2 solids. Each face can occur only once. A plane has initial gap g₀ = (X − origin)·n. For `"kind":"pin"`, replace `normal` with `axis` and positive `radius`. The infinite cylinder uses outward radial n and g₀ = distance to axis − radius. Directions are normalized. Keep pin quadrature points off the axis. Point n into the body, for example upward for a floor and downward for a ceiling. Model Check warns when n points out of the selected faces or runs along them.

Optional pin `boreRadius` replaces the interpolated radial distance in g₀. Each selected face node must match this positive radius to within one part per million. Normals and quadrature areas still use the mesh.

**Penalty contact** is the frictionless default when `contact` is absent. At each face station, g = g₀ + n·u and pressure = penalty × max(0,−g). Positive penalty is in N/mm³. Normals and area weights stay fixed. Check `results[i].contact` for gap, pressure and force on the body, and `contactEnergy` for stored penalty energy. Higher penalty reduces penetration but can worsen conditioning. Large sliding and rotating normals are outside this approximation.

### Elastic hard contact

```json
{"steps":{"factors":[0,1]},"contact":{"method":"hard","friction":0.3,"tolerance":1e-8,"maxSweeps":50000}}
```

Hard contact requires linear elastic elements and stepped equilibrium. The restrained structure must be stable before contact. Omit obstacle `penalty` or supply a positive value that hard contact ignores. The solver enforces nonnegative gap and normal force with zero gap at loaded points within tolerance. Default tolerance is 10⁻⁸ mm and must be positive. The default sweep cap is 50,000, with integers from 1 to 1,000,000 allowed.

The optional Coulomb coefficient `friction` ranges from 0 to 2 and defaults to zero. Small sliding uses incremental tangential motion from the previous frame. Friction lies inside the disk of radius μ times normal force and opposes sliding at the limit. Include reversals explicitly. Inspect `steps.frames[i].contact` for total reaction, friction, cumulative positive `frictionWork` in N·mm and face means. Final samples include total `reaction`, tangential `friction` in N, `slip` in mm and `status`. Redundant constraints can make point pressures nonunique. Compare integrated forces under refinement.

Limits include 20,000 surface samples, one million sample-frame pairs and 1,024 cached compliance columns across the history. Each candidate consumes one column without friction or three with friction. Column count times active DOFs must stay within eight million, and column count times factor entries within one billion. The sum of `columns² × (sweeps + 1)` across solves is limited to six billion.

## Remote loads

```json
{"loads":[{"kind":"remote","group":"Tip","vector":[0,0,-100],"point":[40,10,0],"moment":[200,0,0]}]}
```

Supply total force F, optional absolute global application point P (default patch centroid c) and optional free couple M in N·mm (default zero). For a pure couple supply a zero force triple. On a complete 3D face patch of area A, traction is F/A + ω × r with r = X − c. Solve [∫(‖r‖²I − rrᵀ)dA]ω = M + (P − c) × F. The patch remains deformable. Planar edges, singular patch inertia and `linear` scaling are unsupported.

## Axial interfaces

Set positive `k` in N/mm and an `interface` object on Spring2 or Ground1. Use stepped or transient analysis. Opening δ is the axial projection of second minus first displacement, or the ground spring node displacement. A separated spring follows its first-to-second axis, and an opposing `dir` is rejected. For coincident nodes or ground, `dir` sets the axis and defaults to +X.

| `interface` | Axial force |
| --- | --- |
| `{"kind":"gap","clearance":0.1}` | k min(0, δ + clearance), with clearance ≥ 0. |
| `{"kind":"cable"}` | k max(0, δ). |
| `{"kind":"cohesive","onset":0.1,"failure":0.3}` | Require 0 < onset < failure. Tension rises linearly to k × onset then falls linearly to zero at failure. Unloading and reloading follow the secant from maximum opening to the origin. Compression retains k. Complete failure dissipates k × onset × failure / 2. |

Read `results[i].resultants[0]` for extension, force and law-specific state. These scalar connectors carry no shear. Open gaps and softening can leave a mechanism or indefinite tangent.

## Layered shells and member sections

For flat Shell3 or Shell4, keep parent E and ν for drilling stabilization and Shell4 transverse shear. Use zero eigenstrain. Stack 1–128 perfectly bonded plies from local −z to +z. Local x follows the first edge, z follows the cross product of the first and last edges from node zero, and y = z × x. Positive angles run from x toward y in degrees.

```json
{"props":{"E":10000,"nu":0.3,"thickness":1,"layers":[
  {"t":0.5,"E1":135000,"E2":10000,"nu12":0.28,"G12":5000,"angle":0},
  {"t":0.5,"E1":135000,"E2":10000,"nu12":0.28,"G12":5000,"angle":90}
]}}
```

Each ply requires exactly those six fields. Thickness and moduli must be positive, 1 − ν12² E2/E1 > 0 and total ply thickness must match shell thickness within relative tolerance 1e−10. Samples follow station, ply, lower then upper face in shell axes. The model excludes delamination.

Beam2, BeamT2 and Frame2 accept `"section":{"kind":"circle","diameter":20,"inner":16}`. Omit `width` and `height` even from inherited properties. With outer D and inner d (default zero), require 0 ≤ d < D. A = π(D²−d²)/4, Iy = Iz = A(D²+d²)/16 and J = 2Iy. Without `section`, rectangular width along y and height along z each default to 10 mm. For 3D beams, `ref` defines local y by projection perpendicular to the member axis. Avoid parallel directions.


## Small multiplier systems

Set `solver` to `multiplier` for a single linear static solve with Lagrange multipliers. Reduction identifies independent constraint rows and rejects incompatible rows. The augmented dense system includes all active degrees of freedom and one multiplier per independent constraint. The total must not exceed 512. `solver.constraintWork` reports the final reaction dotted with displacement, in N·mm. It is a work check at one state, without an integration over the loading path.
