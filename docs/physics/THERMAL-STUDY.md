# Thermal study on solid meshes

## Thermal tab · fixed bar

The separate **Thermal** tab keeps the original consistent Hex8 capacity as its default. Select **Heat capacity → Lumped · bounded bar** to prevent end-temperature undershoot on the uniform bar. Both options feed the same 3D static calculations and retain 1 s backward Euler steps. The panel reports the nodal range over 180 s and the temperature at x = 20 mm at the selected time.

With uniform ends and insulated sides, the lumped Hex8 solution is uniform across each section. The reduced solver uses 13 axial stations at Δx = 0.01 m. With ρ in kg/m³ and r = k Δt / (ρ cp Δx²), each interior row has diagonal 1 + 2r and neighbors −r. The right side is the previous temperature. The Blood band solver factors once and advances 180 steps. An interior maximum above both end and previous temperatures would violate this row equation. The same argument bounds the minimum. No clipping is applied. This property does not extend automatically to arbitrary 3D meshes in Project.

For ends at 120 and 20 °C, k = 0.24 W/(m·K), ρ = 1,300 kg/m³ and cp = 1,000 J/(kg·K), x = 20 mm at 55 s gives 18.15 °C with consistent capacity and 20.46 °C with lumping. The lumped run stays within 20–120 °C. [The Edge test](../../tests/browser/ui-catalog.cjs) checks these values and toggles back to confirm the original result. [The numerical test](../../tests/unit/test-heat-lumped.js) compares every station and step with an independent discrete sine expansion. That comparison verifies the recurrence. Accuracy relative to the continuous heat equation still requires mesh and time refinement.

## Project · general mesh

Run `node tests/unit/test-thermal-study.js` for the checks or use the DOM-free API below. The embedded worker uses `GFEMThermal` with the same methods.

```js
const T = require('./src/studies/thermal-study')
const {model, options} = T.example()
const heat = T.run(model, {...options, couple:false})
const structural = T.transfer(model, options, heat.temperature)
const result = require('./src/mechanics/elements').solve(structural)
console.log(heat.summary, result.U.at(-1))
```

## Inputs

Use an Elements model with conforming Tet4/10, Hex8/8I/20/27, Wedge6/15/18 or Pyramid5/13/14 solids. Thermal Hex8I uses the ordinary eight nodal shapes. Nodes are XYZ in **mm**. Groups must contain full exterior facets including midside and face nodes. Mechanical loads and constraints never impose a heat source or a temperature.

| Option | Meaning |
| --- | --- |
| k | Positive isotropic conductivity in W/(m·K). |
| cp, rho | Positive specific heat in J/(kg·K) and density in **tonne/mm³** for transients. Multiply kg/m³ by 10⁻¹² for rho. Omitted rho inherits the resolved mechanical density. |
| materials | Optional overrides keyed by Elements material name, e.g. `{Steel:{k:45,cp:470,alpha:12}}`. Named values take precedence over global thermal options. |
| initial | °C scalar or array in mesh node order, default 20. Starting field for a transient or initial iterate for nonlinear steady conduction. |
| dt, steps | Seconds and number of backward Euler steps, up to 10,000. Omit both for a steady solution. |
| capacity | Default `lumped` uses row sums on first-order cells and positive diagonal scaling preserving total heat capacity on quadratic cells. `consistent` uses the integrated shape products. |
| boundaries | Array of thermal conditions listed below. Unspecified surfaces are insulated. |
| couple, reference, alpha | Set couple to true for a final static solve. Reference is stress-free temperature in °C, default 20. Alpha is constant isotropic expansion in **ppm/K**, e.g. 23 for 23 × 10⁻⁶ K⁻¹. |

Each boundary object takes a group name and one action. Supply separate actions to combine surface terms. Positive heat is inward. Temperatures and ambient are °C. Flux and ambient exchange coefficients use square **metres**.

```js
[
  {group:'Root', temperature:120},
  {group:'Tip', flux:2500},                  // W/m²
  {group:'Tip', h:25, ambient:20},           // W/(m²·K)
  {group:'Tip', emissivity:0.8, ambient:20}  // dimensionless
]
```

Temperature, flux and ambient may instead be arrays of one value per solve, starting at t = dt. Initial temperatures precede the first imposed step. Repeated natural conditions add. A prescribed temperature enforces the nodal value and absorbs any applied surface heat in its reaction. Conflicting prescriptions fail. Every steady component requires a temperature or exchange boundary.

## Finite thermal interfaces

Open [thermal-interface.gfem.json](../../examples/thermal-interface.gfem.json) in **Project** and run its steady heat study. Select **Setup → Interfaces…** to change the face groups or edit the interface property. This case can also be run with `node tools/cli/gfem-run.js examples/thermal-interface.gfem.json 2`.

The example has two 10 mm slabs with k = 10 W/(m·K) and a 200 mm² joint. At 120 °C and 20 °C outer temperatures, the area-specific resistances of the slabs and joint sum to 0.001 + 0.002 + 0.001 = 0.004 m²·K/W. Heat transfer is **5 W**, and the two sides of the joint are **95 °C and 45 °C**. Change the property units and enter 0.002 m²·K/W in place of 500 W/(m²·K) for the same result.

Use an `interfaces` array in the thermal options. Each entry takes two named exterior groups and exactly one positive constant. Either of these entries models the same joint.

```js
{from:'Left', to:'Right', conductance:500}   // W/(m²·K)
{from:'Left', to:'Right', resistance:0.002} // m²·K/W
```

Each side must belong to a separate solid component and use distinct nodes. The planar patches must coincide and have opposing outward normals. By default, **Matching** requires identical linear Tri3 or convex Quad4 facets with exactly coincident node coordinates. Group ordering and node numbering may differ. A selected facet can appear in only one interface and cannot also carry an exterior boundary condition. Shared-node meshes already enforce temperature continuity. Gaps, higher-order traces and mechanical contact or bonding are outside this model. Mechanical supports remain necessary on each disconnected body for any subsequent static solve.

Positive power flows from the first group to the second. The formulation integrates conductance times the local temperature jump against the face shape functions on both sides. Equal and opposite terms cancel from the exterior heat balance. Each steady component connected through these interfaces still needs a prescribed temperature or ambient exchange somewhere on the connected assembly. Transient isolated systems can exchange heat internally.

Results include `interfaces` with final signed heat rate in W, mean jump in K and area in mm². `history[].interfaceW` follows interface input order. Up to 32 interfaces and 10⁶ local interface matrix entries are supported. Extremely high conductance can cause poor conditioning. Use a shared mesh for exact continuity.

Run `node tests/unit/test-thermal-interface.js` for the steady layered solution, reversed direction, geometry rejection and energy conservation in each isolated transient slab. The [browser regression](../../tests/browser/ui-project-data.cjs) edits the inputs and verifies the exported interface results.

### Nonmatching planar meshes

Choose **Setup → Interfaces… → Mesh → Nonmatching** or add `nonmatching:true` to an individual interface entry. The two groups may subdivide the same region differently using Tri3 faces and affine Quad4 faces (parallelograms). For example, the following case divides one side of the slab joint into two strips and the other into three.

```js
const heat = require('./src/studies/thermal-study')
const {model, options} = heat.nonmatching()
console.log(heat.run(model, options).interfaces[0])
// overlapCount 4, areaMM2 200, heatW 5, meanJumpK 50
```

The solver clips each face against the opposite mesh in a common planar coordinate system. On each intersection polygon it triangulates the area and applies a six-point degree-four rule to products of the two traces. Both sides use the same quadrature points and weights. The resulting conductance matrix integrates the outer product of the signed shape functions, so a uniform temperature produces zero transfer and the two bodies exchange equal and opposite power.

The solver checks for overlapping faces within either group and verifies the covered area of every facet on both sides to a relative tolerance of 10⁻⁹. Plane and parallelogram checks use 10⁻¹⁰ times the local longest edge. Intersections up to 10⁻¹² times the smaller face area are treated as roundoff. Up to two million facet comparisons are allowed per study, including the within-group checks. Run `node tests/unit/test-thermal-nonmatching.js` for the strip example, crossed triangular subdivisions, transient energy accounting and geometry rejection.

## Interpolation, outputs and limits

The solver integrates shape gradients and capacities using the existing reference rules and sampled physical Jacobians. Conductivity converts to W/(mm·K), and density times specific heat to J/(mm³·K). For k or cp, supply a constant or 2–256 increasing `[°C, value]` pairs. Tables interpolate linearly and hold endpoints. Conductivity uses the current quadrature-weighted cell mean. Heat capacity uses the exact table average between old and new cell means. This approximates local enthalpy for spatially varying temperature. Radiation assumes a uniform large enclosure and a secant coefficient εσ(Ts + Ta)(Ts² + Ta²) evaluated using the facet mean and ambient in kelvin. No view factors or enclosure coupling. Damped fixed-point iteration stops at relative change 10⁻⁹ with a 1 K scale floor or fails after 60 iterations.

`temperature` holds final nodal °C. `curves` gives time in seconds and temperatures or powers. `history` includes surface input, prescribed-temperature reaction, storage rate and balance error in W. Steady results use time zero. Without applied flux the summary reports the largest excursion outside the overall input temperature range across all sampled nodes and steps. Check mesh and time convergence even for zero excursion. The lumped option avoids the coarse Hex8 step undershoot in the test case. Arbitrary distorted or high-order meshes have no general monotonicity guarantee.

`transfer(model, options, temperature)` returns a cloned static Elements case. It adds α × 10⁻⁶ × (cell mean °C − reference °C) to each resolved mechanical eigenstrain. Structural loads and supports survive. Use identical geometry and node order when reusing a field with another load case. The API checks temperature count, not geometric identity. Transfer once from the original case to avoid double expansion. Optional `couple:true` runs this same calculation and returns final XYZ displacement `U` in mm. This is one-way, cell-constant isotropic thermal strain without mechanical feedback or path-dependent evolution.

Elements mesh and linear-solver budgets apply. Up to 256 boundary actions and 10⁶ surface matrix entries are allowed. Step count times total local scalar matrix entries is limited to 2 × 10⁸ and the corresponding nonlinear iteration budget to 4 × 10⁸. Mesh checks sample Jacobians and cannot exclude every inversion.

[Regression tests](../../tests/unit/test-thermal-study.js) compare linear heat flux across all supported families, two layers in series, radiative and convective balances, time-dependent cooling, temperature-dependent conductivity and heat capacity, coarse-step undershoot, free expansion and transfer. These checks cover particular discretizations and idealized conditions.

