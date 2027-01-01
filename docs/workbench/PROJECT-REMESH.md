# Preview a named project remesh

Use Project → Build mesh to define axis-aligned bodies, cuts, local sizing and extra planes. See [Mesh tools](MESH-TOOLS.md) for the recipe. Review the exterior projection and counts, then choose Add to project. Materials start as placeholders and need confirmation before analysis.

Choose a study, then Remesh. For generated assemblies edit sizing on the stored recipe. For other named solid meshes choose an Elements JSON or Gmsh ASCII 4.1 file up to 8 MiB. Optional unused-node removal applies only to unassigned Elements JSON. Review the preview, including the sampled gap and study counts. Apply remesh updates **all** studies sharing that part. Cancel leaves project inputs unchanged. Recheck every region and rerun analyses. Undo restores the previous project inputs.

## Programmatic planning

```js
const P = require('./src/project/project')
const R = require('./src/project/project-remesh')
const p = P.empty()
const id = P.addModel(p, require('./examples/lug.json'))
const {project, report} = R.plan(p, id, require('./examples/lug-fine.json'))
console.log(report)
```

The browser global is `GFEMRemesh`. The ID identifies a study. The optional fourth argument is the replacement mesh recipe. The returned project is an independent proposal. No results or fields are interpolated. Original materials, distributed loads, named supports, cases, structural settings and thermal dependencies stay attached. Replacement mesh material constants and assignments are discarded. Temperature studies require named boundary conditions and a scalar initial temperature. Time series of scalar boundary values stay attached by group name. Solver feasibility and thermal balance still require analysis.

Transfer is restricted to static structural and heat studies with named solid bodies and disjoint, complete exterior groups. Default and saved cases are checked, including inactive cases. Indexed assignments, nodal loads, explicit body accelerations, equations, contact, material history, structural histories, other study kinds and per-element property overrides block transfer. Box recipes must reproduce their geometry and connectivity. Only sizing may change. Separate geometry edits belong in a new part.

The existing region matcher compares names, ambiguity, area, bounds, centroid and integrated normals. The planner additionally matches material ownership of exterior regions and shared internal body pairs. Each patch is checked both ways using all face nodes and one face center against triangles on the corresponding surface. The triangle search uses axis-aligned bounds. Quadratic traces use four subdivisions per parametric direction. The gap limit is 0.5% of the smaller patch bounding-box diagonal. The combined budget is 450,000 triangles and 20 million candidate distance tests. Coarse curved surfaces can fail despite representing the same CAD. Sampling can miss changes between stations, especially on a large patch with small features. A successful report does not certify geometric identity.

Run `node tests/unit/test-project-remesh.js` for the coarse/fine lug round trip, named-case retention, linked heat and structural analysis, safety checks and a pair of displaced load patches with equal aggregate geometry. After bundling, `node tests/browser/ui-project-mesh.cjs` exercises the browser dialogs in Edge with Playwright.

## Intentional radius changes

Ordinary `plan` checks the radius and hoop count because both change the faceted surface. For a generated bored plate or pipe, request a separate geometry edit to transfer assignments to the corresponding new surfaces.

```js
const F = require('./src/mesh/mesh-tools')
const {model, geometry} = F.loadedBore()
const doc = P.empty()
const study = P.addModel(doc, model, 'structural', {}, geometry)
const proposal = R.planGeometryEdit(doc, study, {...geometry, radius: 12})
console.log(proposal.report.join('\n'))
// Review before adopting proposal.project. The source doc stays unchanged.
```

The example changes bore diameter from 20 to 24 mm. The plate recipe stores radius in mm. Pipes accept changes to `innerRadius` and `outerRadius`. Mesh divisions can change in the same edit. Keep plate width, height and thickness or pipe length fixed. The planner regenerates the original mesh and verifies its coordinates, connectivity, material ownership and every complete named patch, even unused ones. Partial or renamed patches, cell overrides and the unsupported inputs listed above block the edit. The destination comes directly from the new recipe. This path uses generated boundary identity instead of the sampled gap test.

Review the faceted volume, support node counts, loaded areas and active structural study's applied force resultant in XYZ order. The preview rounds forces below 1e-13 of the sum of nodal force magnitudes to zero. Boundary roles include default and saved cases and thermal studies. A total force remains fixed as the loaded area changes. Pressure, traction and flux retain their input values, so integrated loads can change. Check remote points, spatial distributions and custom notes manually. Recompute all studies after applying.

Run `node tests/unit/test-geometry-edit.js` for loaded plate and pressurized pipe edits, linked project inputs and rejection cases.
