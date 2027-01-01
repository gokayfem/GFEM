# Multiple contact pairs in explicit impact

Run `node tests/unit/test-impact-multi.js` for the three-body example, an orthogonal corner check and restart tests. The [single-pair study](IMPACT-STUDY.md) describes the constitutive model, timestep, units, pressure and friction algorithm. Its single-pair input remains valid.

```js
const impact = require('./src/studies/impact-study')
const {model, options} = impact.multi()
const part = impact.run(model, {...options, pauseAfter: 80})
const restart = JSON.parse(JSON.stringify(part.checkpoint))
const result = impact.run(model, {...options, restart})
console.log(result.summary, result.curves['Pair 2 normal · N'].at(-1))
```

The browser API is `GFEMImpact.multi()`. All free Tet4 solids share one mesh, velocity array, clock and force assembly. Each body has its own nodes and elements. The demo sends two 2 mm cubes into a 10 × 4 × 2 mm target across a 0.1 mm gap. Both approach at 1,400 mm/s while sliding in opposite directions.

## Different materials by body

Use `impact.mixed()` or `GFEMImpact.mixed()` in place of `multi()` to keep the same geometry and contact settings with three compressible neo-Hookean materials.

| Element material | E (MPa) | nu | rho (tonne/mm³) |
| --- | ---: | ---: | ---: |
| Target | 5 | 0.25 | 1e-9 |
| Striker | 9 | 0.30 | 1.5e-9 |
| Second | 3 | 0.20 | 0.8e-9 |

Keep `model.props` with `hyperelastic:true` and a complete default material for untagged elements. Set `element.material` to a key in `model.materials` for each Tet4 in a body. For example, `model.materials.Striker = {E:9, nu:0.30, rho:1.5e-9}`. Assignments use element tags independently of contact surface names. Each entry requires finite positive E and rho and finite 0 ≤ nu < 0.5. The only optional field is `hyperelastic:true`. Even unused entries are validated.

Each Tet4 contributes its own lumped mass, stress, energy and timestep bound. Keep the material table and assignments unchanged when resuming. Run `node tests/unit/test-impact-mixed.js` to check both backends against isolated tetrahedra, uniform materials and uninterrupted histories. The mixed demo reaches 1.434 N combined peak force in a 208-step JavaScript run.

## Inputs

Use an ordered array of 1 to 32 pairs in place of the top-level contact fields. The demo uses these settings.

```js
options.pairs = [
  {master:'Target', slave:'Striker', penalty:25, friction:0.25},
  {master:'Target', slave:'Second', penalty:18, friction:0.1}
]
```

Each surface names a group of distinct exterior triangles. Within one pair the two surfaces must have disjoint nodes. Penalty is positive in N/mm per slave node. Friction defaults to zero and can range from 0 to 2. The solver rejects repeated combinations of a slave node and master triangle, including aliases. Different strikers may share one target. One slave node may also contact different master surfaces simultaneously. The solver rejects self-contact and reciprocal definitions with shared triangles on both sides. Avoid other overlapping physical interfaces.

Every pair selects its own current projection per slave node and tracks facet changes separately. The timestep estimate sums the frozen penalty bounds for all pairs. When any pair has more than 8 slave nodes, active contacts from all pairs accumulate on shared nodes and the larger estimate applies. Each step adds every pair's search estimate to the work budget. Tangential impulses are sequential in input order. Check sensitivity to pair order and step size where sticking matters. Preserve pair order and coefficients when restarting.

Only declared interfaces interact. Use initially clear bodies and select faces that remain appropriate through the motion. The one-sided projection can miss edges and can give false contact on the back side of a surface. There is no automatic body collision search, self-contact or simultaneous sticking solve.

## Reading the results

Pair numbers start at 1 in input order. The curves `Pair 1 normal · N` and `Pair 1 penetration · mm` give summed normal force magnitudes and maximum penetration on that interface. Overall normal force is the sum across interfaces, even for opposing forces. Overall penetration is the maximum. Impulse, friction loss and conservation checks cover the full assembly.

In the 220 µs demo both pairs are active at step 80. The JavaScript run took 201 steps, reached 1.354 N combined force and 0.01184 mm penetration, and dissipated 0.02556 N mm. Limiting the step to 0.5 µs reduced maximum relative energy error from 0.000145 to 0.0000237. These are numerical consistency checks. The tests also compare each isolated striker, integrate independent Coulomb limits, check linear and angular momentum, and compare resumed histories exactly with uninterrupted runs on both backends. A separate corner test checks that one node generates 0.001 N and 0.002 N on orthogonal deformable walls after the first drift.
