# Moving fluid and flexible solids

Run `node tests/unit/test-moving-fluid.js` from the repository root. To explore the example in Node, use the following calls.

```js
const fluid = require('./src/studies/moving-fluid')
const {model, options} = fluid.example()
const result = fluid.run(model, options)
console.log(result.summary, result.warning)
```

The example seals a 4 mm deep fluid chamber under an 8 × 8 × 1 mm elastic lid with its edges fixed. Initial gauge pressure drives the lid. The bottom and side walls restrain normal motion. The sample mesh has only two layers through the fluid and one through the lid. Refine both regions before interpreting bending or local pressure.

## Inputs and interpretation

Use a conforming positive-volume Tet4 mesh in mm, N, s, MPa and tonne/mm³. Assign the material ID in `options.fluid` to fluid cells. Supply reference density `rho` for both phases. The fluid uses `options.bulk` and initial `options.pressure` in MPa. Fluid E and nu in the example are display placeholders. Solids require `hyperelastic: true`, positive E and 0 ≤ nu < 0.5. Keep loads empty. Supports accept zero or free (null) Cartesian coordinates. Optional `velocity` contains one XYZ triple per node in mm/s with zero restrained components.

Shared triangles tie all three components of motion. The two phases contribute separate forces and lumped masses to one acceleration at each common node. Velocity Verlet advances the mesh with fixed `dt` in seconds. The Blood kernel evaluates compressible neo-Hookean solids and a pressure-only material with volume ratio J, reference density ρ₀ and bulk modulus K.

- Density is ρ₀/J and pressure is p₀ + K(1/J − 1).
- Fluid potential per reference volume is K(J − 1 − ln J) − p₀(J − 1). The history shifts its minimum to zero.
- Interface power into the solid sums v · (fluid force − fluid mass × common acceleration) over tied nodes. Work integrates this power by the trapezoidal rule. Omitting fluid inertia at the interface would bias the comparison with solid energy.

Final U and V are nodal vectors. Cell pressures follow element order, with null for solids. Mean pressure uses current volume. Interface motion tracks the largest displacement magnitude among shared nodes, so it has no direction. Energy and work defects are maxima normalized by initial energy with a floor of 10⁻¹² K times initial fluid volume.

## Verification

For the same 216 µs chamber transient the final displacement differences shrink by about four on successive time step halvings. The test compares work to the gain in solid energy over the complete history.

| Steps | dt (µs) | Maximum relative energy drift | Relative work defect |
|---:|---:|---:|---:|
| 360 | 0.60 | 3.47e-5 | 3.99e-5 |
| 720 | 0.30 | 8.68e-6 | 9.98e-6 |
| 1440 | 0.15 | 2.17e-6 | 2.49e-6 |

An independent small-amplitude check uses a guided 8 mm column, fluid below and solid above the midpoint. Both densities are 10⁻⁹ tonne/mm³, K = E = 4 MPa and nu = 0. The linearized phases have matching speed c = √(K/ρ₀) and impedance. With fixed ends and axial initial velocity A sin(πz/L), A = 10⁻⁴ c, the exact linear solution at t = L/(2c) has displacement AL sin(πz/L)/(πc) and fluid pressure −ρ₀cA cos(πz/L). The test compares displacement at each node with the pointwise solution. For pressure it compares each fluid tetrahedron with the analytic average over its axial layer. Errors below are maximum absolute errors divided by the respective wave amplitudes.

| Axial layers | Steps | Displacement | Pressure |
|---:|---:|---:|---:|
| 8 | 40 | 0.006601 | 0.006376 |
| 16 | 80 | 0.001658 | 0.001592 |
| 32 | 160 | 0.000420 | 0.000363 |

This check refines space and time together. The nonlinear solution can differ from its linear limit even on fine meshes. Additional tests cover rest, free-body linear momentum, pure fluid shear at constant volume, both phases' forces against finite differences of energy, invalid inputs and cell collapse.

## Limits

The mesh moves with the material. There is no remeshing, viscosity, cavitation, shock treatment, interface slip or separation. Negative gauge pressure can persist. Ties constrain tangential motion even though the fluid itself has no shear stiffness. A positive J alone cannot detect excessive shear or all mesh intersections.

The reference acoustic time limit uses 0.2 times the smallest ratio of cell altitude to phase wave speed. Deformation may require smaller steps. The driver restricts |p₀| < K/4, 20,000 steps and five million cell-steps. It stops for J < 0.25 or energy drift reaching 10%, and warns above 1% energy or work error. Refine time and mesh independently and inspect local distortion. The checks establish numerical behavior for these cases only.

