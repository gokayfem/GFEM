# Static mechanics in GFEM Mechanical 0.3

The default Static Structural case is **Link · driven pin**. It prescribes travel and computes the force. Choose **Link · bearing force** when the applied force is known. Both examples fix the large bore. **Link · bushing** replaces that restraint with an elastic mount. The **Bore map** shows pin or bearing pressure, which measures normal loading on the bore. The **Stress** plot shows equivalent stress inside the solid. These two quantities can peak at different locations.

## Reproducible examples

The following results use the bundled WebAssembly engine at the default mesh level (`n=8`), with gravity and thermal strain off. The links use E = 70 GPa, the shaft and flange use E = 210 GPa, and all use ν = 0.30. Motion is the largest nodal displacement magnitude. Stress is the largest von Mises value at any of the eight integration points per cell. Select **Element peak** to compare with it. An extrapolated or averaged plot can give a different maximum.

| Preset and loading | Hex8 cells | Motion (µm) | Stress (MPa) | Solid energy (N·mm) | Joint energy (N·mm) | Free residual norm (N) |
|---|---:|---:|---:|---:|---:|---:|
| 6 · Uniform pull, 9,600 N along X | 768 | 71.690 | 88.133 | 298.380 | 0 | 4.17 × 10⁻¹⁰ |
| 7 · Bearing force, 9,600 N along X | 768 | 88.124 | 122.926 | 388.983 | 0 | 4.63 × 10⁻¹⁰ |
| 8 · Driven pin, 0.10 mm along X | 768 | 79.170 | 114.927 | 322.882 | 5.237 | 2.06 × 10⁻¹⁰ |
| 9 · Shaft, 200 N·m about X | 768 | 36.512 | 63.237 | 228.142 | 0 | 1.85 × 10⁻⁹ |
| 10 · Flange, 15,000 N along X and 150 N·m about Z | 600 | 8.715 | 64.205 | 42.975 | 0 | 1.53 × 10⁻¹⁰ |
| 11 · Bearing force as in 7, with elastic mount | 768 | 101.374 | 122.926 | 399.159 | 53.442 | 5.76 × 10⁻¹⁰ |

Presets 6 and 7 transfer the same resultant through the small bore. Changing its distribution changes the sampled peak stress by about 35 MPa. In 11, the support compliance adds about 13 µm to the maximum displacement. Preset 9 fixes the left end and loads the right end. Preset 10 fixes the walls of all four bolt holes and loads the free hub end. No bolts, preload or mating flange are modeled.

To reproduce the table with Node.js, save the following at the repository root as `results.cjs` and run `node results.cjs`. Residuals near roundoff can vary by build.

```js
const {preset, solve} = require("./src/models/model.js")
for (const id of [6, 7, 8, 9, 10, 11]) {
  const s = solve(preset(id))
  const motion = Math.max(...s.U.map(u => Math.hypot(...u)))
  console.log(id, s.m.H.length, motion*1000, Math.max(...s.vm),
              s.energy, s.jointEnergy, s.res)
}
```

## Geometry and mesh

The **Support** pane can release individual flange holes, identified by their +Y, +Z, −Y and −Z positions. **Balance** lists the resultant and moment about the global origin for each hole. The mask affects supports only. A force assigned to the bolt-hole group still acts on all four walls. The shaft twist is the tip rotation minus the root rotation, in degrees. Each end rotation is an unweighted least-squares fit of an infinitesimal rotation about X to the nodal displacements.

In **Stress**, choose von Mises, one of the six global tensor components, principal stresses σ₁ ≥ σ₂ ≥ σ₃, or maximum shear (σ₁ − σ₃)/2. For a signed field, **Element peak** shows the integration point of greatest absolute magnitude in each element with its original sign. **Nodal average** recovers the tensor first. The **Compare** table always reports peak sampled von Mises stress.

The `examples` directory contains editable JSON and native inputs named `pin`, `bearing`, `shaft`, `flange` and `bushing`. From the unpacked folder, run `.\native\gfem.exe examples\pin.gfem > nodes.csv` in PowerShell for the driven pin.

Edit the dimensions in **Geometry**. All lengths below are in mm. The limits keep the templates within their supported parameter ranges. Each solve still checks cell geometry.

| Part | Defaults | Accepted dimensions |
|---|---|---|
| Connecting link | Center spacing 79, bore diameters 20 and 14, large boss thickness 16 | Spacing 65–200, large bore 10–24, small bore 6–17, thickness 8–32. Large bore diameter must be at least the small bore diameter. |
| Hollow shaft | Length 140, barrel diameter 44, through bore 20, journal 32 | Each dimension 0.1–10,000. Bore < journal ≤ barrel. Bore and the journal-minus-bore diameter difference must each be at least 1% of barrel diameter. Length is 0.1–100 times barrel diameter. |
| Pipe flange | Plate diameter 120, central bore 40, bolt holes 12, plate thickness 12, total length 54 | Plate diameter D = 10–1,000. Bore 0.15D–0.45D, bolt holes 0.05D–0.15D, thickness 0.04D–0.20D, hub extension beyond the plate 0.08D–0.80D. |

The link bosses have fixed outer diameters of 48 and 34. Total span is center spacing plus 41. Thickness scales the entire Z profile, including the small boss and recessed web. The shaft runs along X with two journals and tapered shoulders. The flange also runs along X. The hub diameter is 0.52D and the bolt circle diameter is 0.76D.

The meshes share nodes across internal interfaces. A second material occupies the right half of the link or shaft, or the hub extension of the flange. All parts use small-strain isotropic elasticity with full 2 × 2 × 2 integration. **Compare** changes angular sampling and selected subdivisions. Some counts remain fixed, including two layers through the link thickness, two through the shaft wall and two through the flange plate. Use **Mesh → Export .msh** to save the mesh and surface groups. Keep the case JSON for material, support and load settings.

## Loads and supports

**Clamp** fixes all three translations at every node of the selected end region. A uniform pull distributes one vector over the full region by area. On a bore this can transmit shear and pull on the opposite side. A clamp can also create large local stresses at its edges.

**Bearing force** prescribes a resultant in the XY plane on either link bore. With signed magnitude F and angle θ measured from +X toward +Y, write the force vector as `P = F (cos θ, sin θ)`. Let A be the full faceted bore area and m a facet unit normal pointing radially into the solid. The constant pressure on the facet is

```text
p = 4 max(0, P · m) / A
force at each of its four corners = p × facet area × m / 4
```

For evenly spaced, diametrically paired facets, summing the corner forces recovers P up to roundoff. Tangential and unloaded facets carry zero pressure. The default bearing load peaks at 62.16 MPa. This distribution is prescribed independently of deformation. It cannot predict engagement or clearance.

**Driven pin** clamps the base bore and moves a rigid driver inside the opposite bore. At each driven node let e be the radial unit vector from the undeformed bore center, d the imposed XY travel, u the node displacement, g the radial clearance, Aᵢ the tributary area and k the pressure stiffness.

```text
compression δ = max(0, e · (d − u) − g)
pressure p = k δ
force on the link = Aᵢ p e
stored spring energy = Aᵢ k δ² / 2
```

Each travel component is limited to ±1 mm, clearance to 0–1 mm and k to 1–10⁷ N/mm³. Preset 8 uses g = 0.02 mm and k = 50,000 N/mm³. At the default mesh the largest compression is 1.209 µm. This is the penetration allowed by the penalty law. Increasing k reduces compliance and can worsen conditioning. Directions stay fixed and the gap is linearized. The model omits friction, pin bending, finite sliding and surface-to-surface contact.

**Bonded mount** grounds each selected node through three bilateral springs. At a link bore the directions are radial, tangential and Z. On the shaft and flange they are X, Y and Z. In local direction j the force is `−Aᵢ kⱼ uⱼ` and stored energy is `Aᵢ kⱼ uⱼ² / 2`. Preset 11 uses 1,500, 500 and 500 N/mm³. Each stiffness must be 1–10⁷ N/mm³. The mount can transmit tension and has no separation, damping or hysteresis.

## Checking a solution

The joint solver updates the active springs, factors the tangent and searches along the Newton direction. After solving, a separate integration of solid stresses gives internal nodal force `I` and elastic strain energy. Spring energy is reported separately. With mechanical load `f` and spring force `G` acting on the solid, free residuals are `I − f − G`. Reactions are `I − f` on fixed DOFs and `G` on free DOFs. The studio reports the Euclidean residual norm and checks force and moment balance. The native CLI prints the largest absolute free residual.

In preset 8 the pin motion is the only source of loading. The pin force and clamp reaction cancel. A nearly zero total reaction is compatible with a large force at each bore. Sum the X reactions on the driven bore alone to reproduce the forces below.

| Preset 8 mesh level | Active nodes | Driven bore force X (N) | Peak pressure (MPa) | Motion (µm) | Stress (MPa) |
|---:|---:|---:|---:|---:|---:|
| 4 | 15 | 8,660.11 | 62.59 | 79.100 | 107.94 |
| 8 | 33 | 8,629.93 | 60.46 | 79.170 | 114.93 |
| 12 | 51 | 8,553.56 | 59.89 | 79.189 | 115.58 |

Displacement changes little while the force and peak pressure continue to change. A small equilibrium residual verifies the discrete force balance. Assess mesh sensitivity, penalty stiffness and boundary assumptions for the quantity of interest. Physical validation and a converged local stress estimate require further evidence.
