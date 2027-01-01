# Using the element library

The **Elements** tab supports single-step statics, stepped equilibrium, linear or nonlinear transient response and undamped modal analysis. Its base linear elastic library has 32 element types. Three ways of modeling each of the five planar types bring the total to 42 base formulations. Three additional mean volume strain choices bring it to 45. **Mixed** is a worked example of a braced frame.

**Lug** opens a curved steel lifting lug with 625 nodes and 289 quadratic tetrahedra. The example fixes the entire underside and applies pressure on the upper bore. Pin contact, fastener flexibility and yielding are omitted. Use **True scale** to see the physical displacement. The automatic scale factor appears beside the contour legend. Use **Assignments** to inspect the constraints and loaded regions.

**Tube** models a thick pressure cylinder with axial motion restrained, Poisson ratio 0.4999 and internal pressure 10 MPa. Select **Volume strain → Pointwise**, then **Solve**. The bore moves about 0.000567 mm. Return to **Mean · B-bar** and solve again. On the same eight radial cells the bore moves 0.002854 mm. The analytical value is 0.002857 mm. The unusually high Poisson ratio exposes volumetric locking.

Support totals include ground spring reactions. Obstacle forces and the negative inertia and damping terms appear separately. Moments are about the global origin and include nodal couples. Hover over a total to see the unrounded components. Axisymmetric models display the axial force for the entire ring.

## Choose an analysis

Open **Properties → Advanced analysis**. The panel filters options by model and material. Review the active settings in JSON before saving. The [advanced guide](ADVANCED.md) gives the case fields and compatible combinations.

| Analysis | What to try |
| --- | --- |
| Static | Use **Rigid end arm** for a small-rotation coupling. Linear equations, ties, rigid arms and local support axes use sparse elimination for static, stepped and transient models. Try **Remote torque** for a distributed couple. |
| Stepped | **Coupon yield and unload** follows J2 hardening. **Rubber stretch** uses compressible neo-Hookean elasticity. **Bond unloading** illustrates an axial cohesive law. Newton iterations may subdivide the requested increments. Newton cases support checkpoint restart. Hard contact uses separate equilibrium iterations without restart. |
| Natural frequencies | Select **Elements → Cantilever · natural frequencies**. Click a mode to inspect its relative shape and effective mass percentages. Playback speed and amplitude are illustrative. See [modal inputs and limits](ADVANCED.md#natural-frequencies). |
| Transient | **Cantilever pulse** uses average-acceleration Newmark integration. Linear cases reuse the effective factor. Nonlinear cases iterate to equilibrium at each time step. Check time refinement and the energy residual. Every free mode needs positive inertia. |

Common load factors scale gravity and loads without independent histories. **Two loads** demonstrates one `loadFactors` array per load. Use `null` to follow the common factor. Blank support factors follow the load in a stepped case and stay at one in a transient case. The first transient frame is at time zero. Use seconds, tonnes, N and mm. Enter density in t/mm³ and gravity in mm/s². Verify any suggested steel density. The load preview excludes gravity and contact.

**Pin** drives the lug onto a stationary cylinder. Plane and pin obstacles act on selected external faces of linear or small-strain J2 solids. Penalty pressure is proportional to penetration. Check both quantities as you vary the penalty and refine the mesh. Normals and areas stay fixed in the reference geometry. This penalty law is frictionless.

**Hard pin** uses elastic unilateral contact in stepped equilibrium. **Slider** adds small-sliding Coulomb friction. The 1 kN preload and friction coefficient 0.3 give a 300 N limit and 81 N·mm of dissipated work over the reversal. The tied platen leaves individual sample forces indeterminate. Inspect resultant force and mean pressure. All these models exclude large sliding.

**Hertz** presses a plane-strain slice against a rigid cylinder. On the finer mesh the hard-contact force is 74.63 N/mm. The load-weighted second moment gives a half-width of 0.9290 mm against 0.9299 mm from [Hertz theory](https://mooseframework.inl.gov/bison/verification/Contact/contact_index.html) at the measured load. The [test](../../tests/unit/test-hertz.js) checks cumulative force over whole faces. The finite slab's approach depends on its remote boundaries.

Use **Play** or drag the history slider to view displacement and the maximum translation curve. The summary and element fields correspond to the final frame. **Results JSON** also retains the frame history.

Try **Transverse tension** for a rotated orthotropic solid, **Mixed brick** for a condensed Hex27 pressure field, **Cross-ply panel** for layered shell behavior and **Hollow cantilever** for a circular tube section. The mixed brick requires finite bulk modulus. Layered shells assume perfect bonding.

## Try a bending comparison

1. Select **Hex8**. The example solves automatically. Choose **True scale**, then **Auto scale** to see the bending more clearly.
2. Click the element at the loaded end and read **Uz** at a node with X = 120 mm. Expect about **0.05614 mm**. The maximum displacement shown in the sidebar includes all three translational components.
3. Under **Properties**, change **Brick formulation** to **Enhanced** and press **Solve**. On the same mesh, Hex8I reproduces the exact tip Uz of **0.100 mm**. The large difference comes from artificial shear stiffness in the coarse standard brick mesh. This case has uniform curvature and zero Poisson ratio.
4. Use **Conditions** to edit restraints and loads. Under **Assignments**, inspect the selected geometry. Drag to orbit, Shift-drag to pan and scroll to zoom. Click an element to inspect its nodes, stress samples and available section resultants.

Edits clear the current solution. **Solve** applies JSON edits. **Save case** preserves the editable model. Save before choosing another example or changing a preset's planar formulation, which reloads the preset. Reference values in the notes apply to the original settings.

## Choose a formulation

| Types | Behavior and active nodal degrees of freedom |
| --- | --- |
| Tet4, Tet10 | Linear and quadratic tetrahedra, XYZ translation |
| Hex8, Hex8I, Hex20, Hex27 | Standard and enhanced eight-node bricks, then quadratic bricks, XYZ translation |
| Wedge6, Wedge15, Wedge18 | Linear and quadratic triangular prisms, XYZ translation |
| Pyramid5, Pyramid13, Pyramid14 | Linear and quadratic pyramids with rational interpolation, XYZ translation |
| Tri3, Tri6, Quad4, Quad8, Quad9 | Plane stress, plane strain or axisymmetry, XY translation |
| Mem3, Mem6, Mem4, Mem8, Mem9 | Flat triangular or quadrilateral membrane in 3D, XYZ translation |
| Shell3, Shell4 | Flat discrete Kirchhoff triangle or MITC4 quadrilateral, XYZ translation and rotation |
| Truss2, Truss3 | Linear and quadratic straight axial bars, XYZ translation. For Truss3 list both ends, then their midpoint. Restrain or support the midpoint transversely. |
| Beam2, BeamT2 | Euler–Bernoulli or shear-flexible Timoshenko member, XYZ translation and rotation |
| Frame2 | Euler–Bernoulli member in XY, X and Y translation plus Z rotation |
| Spring2, Ground1 | Axial spring between two nodes or between a node and ground, XYZ translation |
| Bushing2 | Massless six-axis spring between two nodes, XYZ translation and rotation. The nodes may coincide. |

- **Solids.** Hex8I condenses internal modes locally. It retains eight exterior nodes. Coarse first-order elements can be much too stiff in bending. Check displacement and stress separately as you refine.
- **Planar models.** Use `mode` of `stress` for zero out-of-plane stress or `strain` for zero out-of-plane strain. An element's mode overrides the model setting. Thickness scales stiffness and loaded edge area.
- **Axisymmetry.** Use `axisym` for the entire model. X is nonnegative radius, Y is axial distance and the third normal stress is hoop stress. Restrain X displacement wherever X = 0. Integration includes the full circumference. Apply forces for the whole ring. Twist is excluded. Model Check warns if no element is planar, because the solver then ignores this mode.
- **Surface elements.** List coplanar corners around the perimeter. Local X follows the first edge and positive Z follows the right-hand rule. A membrane has no normal or bending stiffness. Restrain its normal motion or connect it to supporting elements. Shell3 neglects transverse shear deformation. Shell4 includes it. Both use a weak rotational stiffness about the facet normal tied to the in-plane spin.
- **Members.** Shared frame nodes share rotations. A truss transmits only axial force. A member joined to a solid at one node cannot transfer a bending moment through that node's translations alone. Check the load path and remove mechanisms.

## Material and section inputs

Each element inherits model `props`. Its named entry in `materials` overrides those defaults, then the element's own `props` takes precedence. Use **JSON** for local overrides, section axes and new geometry. A local override that its element cannot use is rejected. Model Check warns when no inheriting element uses a model or material default, such as `area` on a beam. It skips `E`, `nu`, `rho`, `thickness` on continuum elements and values equal to the built-in default.

| Property | Meaning |
| --- | --- |
| `rho` | Density in t/mm³ for mass and body loads. Nodal inertia can supplement the element mass. |
| `E`, `nu` | Young's modulus in MPa and Poisson ratio. Require E > 0 and −1 < ν < 0.5. Default ν is 0.3. |
| `eigen` | Uniform free strain, dimensionless, default 0. For thermal expansion enter αΔT. |
| `bbar` | Set to true for volume-averaged dilatation in Hex8 or in plane-strain or axisymmetric Quad4. Other types ignore a material or model default. Default is false. |
| `thickness` | Plane, membrane or shell thickness in mm, default 1 |
| `area` | Truss area in mm², default 100 |
| `width`, `height` | Solid rectangular beam dimensions along local Y and Z in mm, default 10 each |
| `ref` | 3D beam vector projected perpendicular to the member to define local Y. Default is global Y, switching to Z near alignment. Specify it for asymmetric sections. |
| `shear`, `drill` | Shear correction for BeamT2 and Shell4, default 5/6. Shell drilling stabilization factor, default 0.001. |
| `k`, `dir` | Spring stiffness in N/mm, default 1,000. Separated nodes define the axis. For ground or coincident nodes, supply a direction or accept global X. |
| `kt`, `kr` | Bushing2 uses three positive stiffnesses in local X, Y and Z for each vector. Translation defaults to 1,000 N/mm per axis and rotation to 100,000 N mm/rad per axis. |
| `dir`, `ref` for Bushing2 | Local X follows `dir`, defaulting to the chord from node 1 to node 2 or global X for coincident nodes. The projection of `ref` perpendicular to X defines local Y, with the same fallback as a beam. |

## Define a case

The **Conditions** editor displays node numbers starting at one. **JSON indices start at zero.** Connectivity follows Gmsh node order, including midside, face and interior nodes. The example below clamps a beam and applies a force and a moment at its tip.

```json
{
  "nodes": [[0,0,0], [60,0,0], [120,0,0]],
  "props": {"E":70000, "nu":0.3, "width":12, "height":20},
  "materials": {"Steel":{"E":210000}},
  "elements": [
    {"type":"Beam2", "nodes":[0,1], "material":"Steel"},
    {"type":"Beam2", "nodes":[1,2]}
  ],
  "groups":{"Root":[[0]], "Tip":[[2]]},
  "supports":[{"group":"Root", "values":[0,0,0,0,0,0]}],
  "loads":[{"group":"Tip", "kind":"nodal", "vector":[0,0,100,0,-500,0]}]
}
```

Target either `nodes` or a named `group`. Support values follow X, Y, Z in mm and rotations about X, Y, Z in radians. A blank field, JSON `null` or omitted trailing entry leaves that component free. Conflicting prescribed values are rejected. Loads add together.

| Load kind | Input and distribution |
| --- | --- |
| `nodal` | `vector` gives forces in N and optional moments in N·mm **at each** distinct target node. Model Check flags repeated IDs in `nodes`. |
| `force` | `vector` is a **total** XYZ force in N, distributed by area over the group. |
| `traction` | `vector` gives global XYZ force per unit area in MPa. |
| `remote` | Distributes a resultant force and moment over a compatible face group. See [advanced loads](ADVANCED.md). |
| `pressure` | Positive `value` in MPa acts opposite the oriented normal. |

Distributed loads require a group of distinct exterior solid faces, planar edges or whole shell/membrane facets. Include all higher-order nodes. For example, a quadratic planar edge is `[end1,end2,mid]`. The solver uses the parent element's orientation. Use nodal loads for beam ends and shell edges. Traction and pressure optionally take `"linear":[a,b,c,d]` to multiply the load by a + bx + cy + dz at each integration point.

## Read and exchange results

**Peak von Mises** is the largest sampled value in each element. It can miss a peak between samples. Stress rows are `[xx,yy,zz,xy,yz,xz,mises]` in MPa. Structural elements report in local axes. Compare tensor components across facets only after transforming them to a common basis.

- Beam samples cover normal stress at four corners of each end. Shear and torsion are separate resultants. These samples cannot establish the maximum equivalent stress over the full section.
- Single-material shell samples alternate lower and upper faces at each integration point. Membrane forces `N` and shell moments `M` use local XX, YY, XY order in N/mm and N·mm/mm. Shell4 also reports transverse forces `Q` in N/mm.
- Springs report force and extension. They have no stress samples. The UI includes the ground spring force in support totals. Programmatic `R` reports imbalance on constrained components, including equation participants. Obstacle reactions appear separately in element contact samples.
- Bushing2 reports local forces `Fx, Fy, Fz` and couples `Mx, My, Mz` at the midpoint, without stress samples. Each node moves the midpoint through its translation and small rotation. For chord **d** from node 1 to node 2, the relative displacement is **u₂** − **u₁** − ( **θ₁** + **θ₂** ) × **d** / 2 and the relative rotation is **θ₂** − **θ₁**. A transverse force therefore contributes an additional moment at each node. For dynamics, supply inertia through attached elements or nodal masses and rotary inertia.

**Open mesh / case** accepts model JSON or Gmsh **4.1 ASCII** solid and XY meshes. Physical groups identify material regions and boundaries. Point groups, and edge groups on solid meshes, are skipped and listed in the import status and model notes. Replace placeholder material values and assign loads and restraints. Only XY meshes receive a placeholder thickness. **Results JSON** stores `{model,result}`. **Gmsh** writes a **2.2 ASCII** visualization file with displacement, rotation, applied loads, constraint reactions, sampled peak stress and energy. For modal results, Gmsh instead writes mass-normalized nodal translations and any nonzero rotations for each mode, with frequency in the field name. To reopen the analysis, use **Save case**.

## Script a solve

Run from the source directory with Node and the matching `native/gfem.wasm`.

```js
const example = require('./src/models/element-examples')
const {solve, topology, types} = require('./src/mechanics/elements')
const m = example('Quad8', 'stress')
const s = solve(m)
const i = m.groups.Tip[0][0]
console.log(s.U[i][1], s.energy, s.results[0].samples)
```

`types` lists the available elements. `topology(m)` returns the cells and exterior boundaries. For modal analysis, `solve(m).modal.modes` contains the requested eigenpairs. For other analyses, `solve(m)` returns six entries per node in `U`, `R`, `f` and `fixed`, plus per-element `results`, total `energy` in N·mm, active DOF count `nd`, band `width`, solver statistics in `solver` and maximum equilibrium residual. For equations, check equilibrium in reduced coordinates. Stepped results include `steps.frames`. Newton cases also return `steps.checkpoint`. Transient results include `transient.frames` with displacement, velocity, acceleration, reactions and energy diagnostics. Browser equivalents are `elementExample` and `ElementLibrary`. See [native library instructions](../development/NATIVE-ELEMENTS.md) for native execution.

## Scope and limits

Choose **Multipliers · small** for an independent solution of the same constraint rows using Lagrange multipliers. It supports single-step linear statics with up to 512 displacement and independent constraint unknowns combined. Automatic mode retains elimination. Neither approach can make conflicting constraints physically meaningful.

See the [0.7 contact and CalculiX checks](../reports/CHECKS-0.7.md) for the graded hard-contact study.

In the elastic **Pin** example the reaction rises from 12.22 to 16.98 kN when contact stiffness rises from 10,000 to 40,000 N/mm³. At the default 20,000 N/mm³, going from 289 to 496 cells changes the force from 14.84 to 14.31 kN. Neither the mesh nor the contact penalty has been shown to converge. Inspect gap, reaction and local pressure separately.

The [hard pin study](../../examples/hard-study.json) compares 289, 496 and 1,543 Tet10 elements at 10⁻⁸ mm tolerance. Interpolated bore geometry gives 23.27, 21.27 and 17.08 kN. Using the nominal 12 mm bore for the initial gap gives 18.52, 17.97 and 16.77 kN. The corresponding peak samples are 446, 435 and 1,153 MPa. Tightening the tolerance cannot establish mesh convergence.

The B-bar option replaces the trace of the strain with its volume-weighted element mean during assembly and stress recovery. The deviatoric strain remains pointwise. It retains full quadrature and requires ν < 0.5. It does not introduce an independent pressure unknown or guarantee pressure stability. Check refinement near incompressibility.

The source bundle includes `docs/audit/coverage.csv` with the original 859 vendor index rows. An **Analogue** shares some topology or static behavior. Read the scope check on each row. The mapping does not imply equivalence to the named commercial element.

The browser accepts files up to 8 MiB. Solves allow up to 12,000 nodes, 10,000 elements and 10 million local stiffness entries. Gmsh import for Elements and `tools/cad/step-mesh.py` enforce the same node and element limits. For ordinary solves choose **Automatic**, **Sparse** or **Banded** under **Solver**. For active DOFs n and band width w, the banded path requires nw ≤ 4 million and nw² ≤ 900 million. Automatic selects sparse Cholesky for equations, local axes or costly bands. Sparse storage includes symbolic fill and allows up to 8 million factor entries. Graph and work limits may bind sooner. Both paths need positive definite reduced systems. A mechanism or loss of tangent stiffness can prevent factorization.

Histories allow up to 10,001 frames and 200,000 node-frame pairs. Matrix work and nonlinear evaluations have additional budgets. Shorten the history or reduce the mesh if the solver reports a resource limit.

Use shared node IDs across compatible interfaces, including all higher-order trace nodes. Geometric coincidence alone does not connect parts. Keep Jacobians positive. Checks at nodes and integration stations do not certify the entire interior of a curved element. Review distorted cells, reaction balance, sensitivity to constraints and mesh convergence.

**Static Structural**, **Imported Mesh** and the dedicated dynamics, thermal and plasticity examples use separate case formats. Configure the corresponding **Elements** analysis explicitly. The standalone `native/gfem.exe` reads its own Hex8 case format.

