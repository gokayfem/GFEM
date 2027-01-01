# Acoustic fluid–structure coupling

A sealed, constant-area column of compressible liquid pushes on a planar face group of a 3D elastic structure. The fluid pressure changes as the structure moves. The model resolves longitudinal acoustic waves and their reflections. It excludes flow through the column, viscosity, cavitation, free surfaces, lateral fluid modes, SPH particles, large deformation and changes in wetted area. Pressure is an acoustic perturbation about an unspecified equilibrium. Negative values do not predict absolute pressure or cavitation.

## Running the study

```js
const fsi = require('./src/studies/fsi-study')
const {model,options} = fsi.example()
const {summary,U,V,curves} = fsi.run(model,options)
console.log(summary)
```

The browser API is `GFEMFSI`. Supply the existing GFEM runtime as the optional third argument. The mesh is a standard Elements model. Use first-order Tet4, Hex8, Wedge6 or Pyramid5 solids with linear elastic stiffness and density. Select one complete planar exterior group with consistent outward normals and at least one free normal displacement. A group can contain multiple faces. Use homogeneous Cartesian supports. Omit the loads field or supply an empty array. Remove gravity, added inertia, histories, equations and contact before running. The implementation limits the structure to 500 elements and 128 free DOFs, the column to 2–300 cells and the run to 20,000 steps. A combined work limit may lower these counts.

| Option | Example | Meaning |
| --- | ---: | --- |
| group | Wetted | Face group on the structure |
| length | 300 | Undeformed column length in mm |
| cells | 60 | Equal acoustic intervals |
| rho | 1e−9 | Fluid density in tonne/mm³ |
| soundSpeed | 1,480,000 | Acoustic speed in mm/s |
| pressure | 0.1 | Uniform initial perturbation in MPa |
| dt | 1e−6 | Step in seconds |
| steps | 1,000 | Number of increments |

U and V contain final displacement and velocity triples per node in mm and mm/s. Curves use seconds. The mean normal velocity curve is signed. Positive values indicate inward motion of the wetted surface and negative values indicate reversal. The summary gives cross-sectional area in mm², maximum absolute mean displacement and speed, maximum absolute and minimum signed interface pressures, peak absolute resultant in N, maximum relative total energy error, initial energy in N mm, acoustic round-trip time in seconds and step count.

## Coupling and conservation

[Elements preparation](../../src/mechanics/elements.js) integrates unit inward pressure on the selected group to obtain a force vector g and area A. The study assembles the actual free structural stiffness and [consistent mass](../../src/solver/mass.js). Mean inward displacement y = gᵀu/A gives the liquid volume change Ay. Pressure p acts through the reciprocal force pg, so structural work equals pA dy even when the surface moves nonuniformly.

The liquid starts at rest with pressure p₀. For fluid displacement w, cell length h and bulk modulus K = ρc², each cell has pressure p₀ − K Δw/h. Its elastic energy is Ah p²/(2K). The sealed endpoint is fixed. Internal nodes carry mass ρAh. The moving endpoint has displacement y and contributes half a cell of inertia to the solid through the same projection. Reported interface pressure subtracts ρh ÿ/2 from the last cell pressure to account for this acceleration.

Implicit midpoint advances the coupled linear equations in one solve with a reused Cholesky factor. This conserves the discrete quadratic energy up to roundoff. The time increment must resolve at least one sample per cell traversal. Smaller steps may be required for structural modes. Check both space and time refinement.

## Independent checks

Run `node tests/unit/test-fsi-study.js`. The example uses a 20 mm Hex8 cube with zero Poisson ratio and restrained transverse motion. Uniform axial motion reduces this discrete structure to mass per area m = ρₛH/3 and stiffness per area k = E/H, where H is cube thickness. Before the first reflection returns, the outgoing wave gives the analytical oscillator equation m ÿ + ρc ẏ + ky = p₀. The test compares the numerical displacement to its closed-form step response. Maximum error divided by p₀/k fell from 0.139% to 0.0345% to 0.00863% for 30, 60 and 120 cells at c dt/h = 0.2.

The default 1 ms run includes two round trips. It gave 0.003217 mm peak displacement and 2.65 × 10⁻¹⁴ relative energy error. The test also integrates interface work against structural energy for uniform and asymmetric supports, checks pressure scaling and zero excitation, and rejects invalid interfaces. These checks verify the reduced equations and numerical implementation. They do not establish experimental accuracy.

