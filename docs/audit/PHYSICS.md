# Particle, thermal and material-response audit

This audit covers the 0.10 working tree. Results below describe specific numerical checks. The acceptance gates at the end are proposed extensions.

## Particle Fluids

[src/fluids/sph-scenes.js](../../src/fluids/sph-scenes.js) creates a dam release, falling drop and colliding sheets with two layers of fixed boundary particles. The model uses metres, kilograms and seconds. [src/fluids/sph.js](../../src/fluids/sph.js) assigns equal particle mass ρ₀d³ and support radius 2d, with at most 12,000 fluid particles and 30,000 particles overall. [native/sph-grid.blood](../../native/sph-grid.blood) builds hashed neighbor rows. The session reserves 100 neighbor entries per fluid particle in aggregate. Severe compression can exhaust this buffer.

[native/sph-step.blood](../../native/sph-step.blood) caps steps using velocity, acceleration, viscosity and, for WCSPH, sound speed. It bounds fluid centers inside a rectangular tank and removes outward velocity at the wall.

- [WCSPH](../../native/sph-core.blood) evaluates density by kernel summation and a seventh-power pressure law clipped to zero below rest density. The sound speed is numerical. Applying a liquid card changes density and kinematic viscosity and resets the run.
- [PBF](../../native/sph-pbf.blood) applies compression-only position corrections, refreshes neighbors and reconstructs velocity from displacement.
- [Simplified DFSPH](../../native/sph-df.blood) projects compression rates and predicted density on frozen neighbor rows. The rate pass skips particles with fewer than 20 neighbors. The projection methods use bounded iteration counts and expose no physical pressure field.

The model lacks deformable boundaries, two-way fluid–structure coupling, general inlet/outlet conditions, multiphase interfaces and thermal transport. Tank clamping can remove kinetic energy. A low displayed maximum compression does not assess density deficits or momentum loss.

## Restart and export

[web/ui/fluids.js](../../web/ui/fluids.js) saves the latest displayed snapshot into the initial scene, preserving fixed wall particles. JSON carries positions, velocities, fluid prefix length, tank, spacing, material, integration controls, gravity, time and optional catalog metadata. The session recomputes neighbors and density. The step counter and last step restart at zero. Editing parameters or resetting a file case starts from the loaded state. [CSV and VTU](../../src/fluids/sph-export.js) contain fluid samples only and cannot resume a simulation. [tools/cli/spatial-cli.cjs](../../tools/cli/spatial-cli.cjs) also accepts JSON.

**Fixed clock failure.** Before the repair, the dam at resolution 8 with imported time 10¹⁶ s accepted a 0.002268 s step. Positions changed by up to 0.00005046 m while the timestamp stayed unchanged. The shared step routine now rejects an unrepresentable request before movement. If adaptation alone makes the step unrepresentable, it closes the session to prevent export of changed particles at stale time. [tests/unit/test-sph-flow.js](../../tests/unit/test-sph-flow.js) covers both cases and exact JSON continuation under identical stepping for all three methods. It also checks free fall, symmetry, compression and dam motion. [Core](../../tests/unit/test-sph-core.js), [export](../../tests/unit/test-sph-export.js) and [CLI](../../tests/unit/test-spatial-cli.js) checks passed. These are numerical consistency checks. Changing the stop time can change the final shortened step and subsequent trajectory.

## Thermal

[web/ui/heat.js](../../web/ui/heat.js) drives [native/thermal.blood](../../native/thermal.blood) on a 120 × 40 × 24 mm bar with 12 × 2 × 2 Hex8 cells, insulated sides, fixed end temperatures and 180 one-second backward Euler steps. Conductivity is divided by 1000 for W/(mm·K). Density in tonne/mm³ times 1000 times specific heat gives J/(mm³·K). Cell-average temperature rise above 20 °C drives isotropic eigenstrain. Separate static solves report free extension and locked-end mean stress. There is no feedback, arbitrary imported thermal geometry, convection, radiation or temperature-dependent constitutive law in this panel.

**New warning.** At 120/20 °C with PEEK inputs k = 0.24 W/(m·K), ρ = 1300 kg/m³ and cp = 1000 J/(kg·K), a node at x = 20 mm reached 18.1548 °C at 55 s. The coarse consistent-capacity discretization can undershoot. The panel now flags excursions beyond 10⁻⁸ °C across all nodes and times, even when section means conceal them. It preserves the numerical solution. [Catalog UI regression](../../tests/browser/ui-catalog.cjs) checks warning and reset. [tests/unit/test-heat.js](../../tests/unit/test-heat.js) showed temporal orders approaching one and two for backward Euler and Crank–Nicolson on a separate smooth cube problem.

## Materials

[web/ui/points.js](../../web/ui/points.js) plots constrained C₁₁ versus orientation, scalar Maxwell shear relaxation and compressible neo-Hookean nominal stress at fixed transverse stretches. Library stiffness uses MPa divided by 1000 for GPa. C₁₁ differs from free-lateral Young’s modulus. [native/history.blood](../../native/history.blood) supports 64 Maxwell branches, while the preset exposes one. The default ramp-and-hold curve matched the analytic exponential response within 10⁻¹⁴ MPa. [Rotation](../../tests/unit/test-ortho.js) and [tangent](../../tests/unit/test-neo.js) checks passed. These plots do not calibrate laws, validate grades or assign arbitrary history models to elements.

## Recommended acceptance gates

1. Compare dam-front position and hydrostatic pressure against independent benchmarks under spacing, step and iteration refinement. Track mass, center of mass, wall impulses and energy loss separately.
2. Resume a paused browser case through the CLI and back. Match uninterrupted results at identical step boundaries. Reject corrupt wall velocities, invalid particle counts and stalled clocks without exporting stale data.
3. Add thermal mesh refinement and a monotonicity-preserving option. Require temperatures within the source-free boundary envelope and convergence of extension and reaction against the analytic steady gradient.
4. Check library-to-solver units and isotropic angle invariance. Compare multibranch ramps with analytic superposition and label constrained versus free-lateral loading in exported data.
