# Mixed linear SI cases

Use the existing version 1 gfem-si wrapper with an Elements model in metres, newtons, kilograms and seconds. Project import converts it to mm, N, tonne and seconds before solving. For raw model objects use require('./src/project/project-units')(model,'fromSI') or the inverse 'toSI'. Conversion returns a copy. A raw Elements file still uses mechanical units.

The converter accepts continuum elements, Truss2/3, Beam2, BeamT2, Frame2, Shell3/4 and flat Mem3/4/6/8/9. Supply E and nu explicitly (nu is optional for trusses and Frame2), and rho for gravity. Requirements apply after merging model defaults, named material and local properties.

| Quantity | SI to mechanical |
| --- | --- |
| Coordinates, support translations, remote points, thickness, beam width and height, circle diameter and optional inner diameter | m to mm, multiply by 1000 |
| Explicit truss area | m² to mm², multiply by 10⁶ |
| Derived beam Iy, Iz and torsion constant J | m⁴ to mm⁴, factor 10¹² from the converted section geometry |
| E, traction and pressure | Pa to MPa, multiply by 10⁻⁶ |
| Density and acceleration | kg/m³ to tonne/mm³, multiply by 10⁻¹². Acceleration in m/s² multiplies by 1000 |
| Nodal entries 4–6 and remote moments | N m to N mm, multiply by 1000 |
| Force, prescribed rotations in radians, reference directions, support bases, Poisson ratio, eigenstrain, shear and drilling factors | unchanged |

Supply thickness for shells, membranes and non-axisymmetric plane cells. Beams and frames require both rectangular dimensions or a circle section. Direct second moment inputs are outside the Elements schema. Unknown fields, unsupported laws, laminated sections, connectors, equations, histories, contact, modal data and point inertia are rejected.

Run `node tests/unit/test-mixed-si.js` from the repository root. The test compares independently solved SI and mechanical models, then reimports the exported case through the project reader and solves again. It checks section geometry, displacements, reactions, applied loads, axes, peak stresses and energy.
