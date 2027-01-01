# Geometry tools

## Cartesian assemblies in Elements

`GFEMMeshTools.example()` returns an editable bracket recipe. `GFEMMeshTools.create(config)` generates an Elements case. In Node use `require('./src/mesh/mesh-tools')`. All coordinates and sizes are millimetres.

```json
{
  "name": "Two blocks",
  "size": 5,
  "boxes": [
    {"id":"Base","min":[0,0,0],"max":[40,20,10]},
    {"id":"Riser","min":[0,0,10],"max":[10,20,30]}
  ],
  "cuts": [{"min":[20,5,0],"max":[30,15,10]}],
  "planes": [[15],[],[]],
  "refinements": [{"min":[15,0,0],"max":[35,20,10],"size":2.5}]
}
```

Only size and boxes are required. Give each positive-volume box a unique ID starting with a letter, up to 48 ASCII letters, digits, hyphens or underscores. Volumes must be disjoint before cutting. Cuts subtract from all intersected bodies. The three plane lists insert X, Y and Z coordinates. Within each projected refinement interval the smallest target spacing wins. All planes propagate across the grid for conformity. Each interval uses the fewest cells that meet the target spacing, ignoring roundoff. Saved meshes built with the earlier rounding can still be remeshed. Distinct nearby planes can create slivers. The generator rejects nearly coincident active planes, overlapping boxes, point or edge joints and fully removed bodies.

A shared face bonds the bodies through common nodes. Every ID becomes a separate editable material with placeholder values. Verify all materials and add conditions before solving. A group such as Base_Xmax contains every exterior Base facet facing positive X, including cut walls. Inspect membership before loading. To isolate a single plane, use the region editor. Disconnected solids need independent supports. The limits are 64 each of boxes, cuts and refinements, 256 explicit planes per axis, 500,000 Cartesian grid points, 12,000 retained nodes and 10,000 elements. Solver budgets apply separately.

`GFEMMeshTools.repair(m)` compacts unused nodes in an unassigned Elements solid mesh. It returns `{model,removed}`, leaving the original intact. It remaps element connectivity and complete exterior groups. Applied conditions, dynamics, contact, equations and orphan group references are rejected. No nodes are welded. It cannot recover inverted cells, intersections or damaged CAD. Run model check after repair.

## Swept cylindrical sleeve

In **Project → Build mesh**, choose **Pipe / sleeve** under Geometry. Enter the inner and outer radii, length and division counts. The panel estimates nodes, cells, radial thickness per layer and the largest outer chord deviation. Preview the mesh before adding it to the project. Edit the Pipe placeholder material and boundary conditions in Elements.

```js
const F = require('./src/mesh/mesh-tools')
const recipe = F.pipeExample()
const mesh = F.create(recipe)
```

The default recipe is `{kind:'pipe', name:'Cylindrical sleeve', innerRadius:15, outerRadius:20, length:60, hoop:32, radial:2, axial:8}`. It gives 864 nodes and 512 linear Hex8 elements. Lengths are mm. Each ring starts at positive X and runs counterclockwise viewed from +Z. The final sector reuses the first sector’s nodes, so no seam constraint is needed.

| Boundary group | Position | Outward normal |
| --- | --- | --- |
| Start | Annular face at Z = 0 | −Z |
| End | Annular face at Z = length | +Z |
| Bore | Inner wall | Toward the axis |
| Outside | Outer wall | Away from the axis |

A positive pressure on Bore acts outward on the material. The model is open at both ends. For a closed-end loading case, include the end thrust and its reaction separately.

Supply positive dimensions with inner radius smaller than outer radius. The hoop count must be an integer of at least 8. Use at least one whole radial and axial division. The usual limits of 10,000 cells and 12,000 nodes apply. Each radius locates vertices of a regular polygon. For hoop count n, radii a and b and length L, the meshed volume is n sin(2π/n) (b² − a²) L / 2. It approaches the circular volume from below. Check hoop refinement when estimating pressure response or curved-wall stress.

**Remesh** preserves geometry and permits changes to radial and axial divisions. To change radii or hoop count, enable the geometry change option described below. Undo restores the previous inputs. Project remesh checks on materials, named assignments and study types still apply. `node tests/unit/test-mesh-tools.js` checks seam closure, signed volume, face orientation, internal and end pressure, axial compression and geometry guards. `node tests/browser/ui-project-mesh.cjs` covers both mesh editors and undo in Edge.

## Plate with a centered through hole

Choose **Project → Build mesh → Geometry → Plate with through hole**. The default plate spans X = −40 to 40 mm, Y = −25 to 25 mm and Z = 0 to 6 mm. Its centered hole has a 10 mm radius. The default 32 hoop, 4 radial and 2 axial divisions produce 480 nodes and 256 Hex8 cells.

```js
const F = require('./src/mesh/mesh-tools')
const plate = F.create({...F.boreExample(), width:90, height:60, thickness:8, radius:12})
const {model, geometry, options} = F.loadedBore()
```

The first call produces an unassigned plate with material **Plate**. The second produces a separate default example with **Xmin** clamped and a total +1,000 N along X distributed over **Bore**. This example idealizes the loading and omits pin contact. The other exterior groups are **Xmax**, **Ymin**, **Ymax**, **Zmin** and **Zmax**.

Enter positive dimensions in mm. The diameter must be smaller than both in-plane dimensions. The hoop count must be a multiple of four and at least eight. Each side receives the same number of equal segments. Rays to the perimeter points intersect the hole at its polygon vertices, so angular spacing varies. Straight chords slightly underestimate hole area. Check hoop refinement and cell quality, particularly for long plates or narrow ligaments. Use positive whole radial and axial counts. Limits are 10,000 cells and 12,000 nodes.

### Reviewing geometry changes

On generated plates and sleeves, **Remesh** initially allows radial and axial changes. Enable **Allow radius and hoop changes and review assignments** to unlock the radius fields and hoop count. Preview the changed volume, group areas and assigned conditions before choosing **Apply geometry change**. A total force stays fixed. A pressure or traction stays fixed per unit area, so its resultant can change. Recompute the studies after applying.

Run `node tests/unit/test-bore-mesh.js` for cell orientation, seam closure, group coverage, volume, pressure direction and reaction balance.

## Multi-solid STEP with Python Gmsh

Install the Python gmsh package separately, then use a trusted standalone STEP export with explicit SI millimetre contexts and closed solids.

```sh
python tools/cad/assembly-mesh.py pair.step --inspect
python tools/cad/assembly-mesh.py pair.step pair.msh --size 4 --order 2 --local Body_1=3 --local Face_5=2
```

Choose actual Body_N, Face_N or Edge_N IDs from inspection. Each local target applies to that entity and recursively to its boundary. Shared entities take the smallest target. Gmsh interprets targets as sizing guidance. For deliberate repair add e.g. `--heal 0.000001` to both commands. This applies OpenCASCADE repair and sewing before indexing. It can change body count, tags, small features and volume. Compare geometry before and after. Review entity IDs after any change to the STEP export, healing or Gmsh version.

Open the ASCII MSH 4.1 file in Elements. Each indexed volume becomes a Body_N material with placeholder properties. Conformal Boolean fragments provide bonded common interfaces. Only exterior Face_N groups are available as load surfaces. Interior faces appear in the provenance record with two body entries. The JSON inside the MSH $Comments section records source filename, Gmsh version, options, imported labels where available, indexed volumes, fragment tags, areas, centroids and mesh counts. Measures are mm³ for bodies and mm² for faces. Retain the original MSH for this metadata. Original assembly constraints and CAD material definitions are outside the conversion scope.

The converter checks volume preservation through fragmentation, ambiguous overlaps, isolated point or edge joints, detached geometry and sampled minimum determinants. It writes a temporary file before replacement. Existing output requires `--force`. Limits include 32 MiB STEP, 128 bodies, 10,000 body plus surface entities, 8 MiB MSH and the Elements mesh limits above. Complex geometry can still exhaust native resources before final checks. Check feature resolution, supports, contact assumptions and convergence independently.

Run `node tests/unit/test-mesh-tools.js` and `python tests/native/test-assembly.py` from the repository root. The latter uses Python gmsh and Node to round-trip Tet4 and Tet10 meshes through the actual Elements reader. Tested locally with Gmsh 5.0.0.

