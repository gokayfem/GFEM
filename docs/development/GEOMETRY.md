# Geometry Generation studio

Open **Geometry Generation** to model in millimetres without a Project or assistant connection. The R7 radial engine opens in Rendered mode. Open **Examples → R7 exploded view** to inspect the separated barrels, heads and shaft. Use **Undo** to return to your previous scene. Select a barrel in Scene and open Shape to edit its revolved fin profile, or use Finish to change its appearance. The R7 is a display assembly of overlapping closed shells. Its summed volume includes overlaps. It has no internal mechanism or validated engineering materials.

**Examples → R7 radial engine** reloads the assembly. Choosing a shape type immediately after loading the starter opens that example on its own. Select a part first to replace just that part. Choose **Kingfisher** or **Bird · implicit surface** from **Examples**. Use **New** in the editor for a cylinder.

1. In **Scene**, add, duplicate or select an object. The top type picker replaces the active shape with an example. Edit **Shape** fields or **Recipe JSON**, then choose **Update geometry**. Recipe JSON is checked shortly after you stop typing. **Reset** drops the draft. Resolve drafts before changing objects, exporting or asking for a preview.
2. Drag to orbit, Shift-drag to pan and scroll to zoom. With the viewport focused, the arrow keys orbit, Shift with the arrow keys pans and **+** and **−** zoom. Two-finger pan and pinch zoom work outside **Edit mesh** and **Sculpt**. Use **Move**, **Rotate** or **Scale** in the viewport or enter local XYZ values in **Scene**. Children inherit parent transforms and visibility. Keep at least one object visible.
3. Add up to 16 ordered **Modifiers** per surface. Use **Mesh** to check triangulation and **Finish** to set color, roughness and metallic appearance. **Save recipe** preserves the editable scene, including hidden objects. Solidify offsets along angle-weighted normals and lengthens the offset at folds, up to 4×, to hold the wall thickness. If a bevel is too wide for its faces, the status reports the reduced width.
4. **Edit mesh** moves a vertex, edge or face. **Sculpt** deforms nearby vertices. The first edit or stroke converts the active shape and its modifiers to a triangle mesh and clears the stack. Save before editing to keep a parametric copy. Undo and Redo each retain up to 20 steps. Recent steps reuse their built meshes, and older large steps are rebuilt.

Geometry edits, including unapplied Shape changes, are autosaved as a draft in browser storage (IndexedDB). After a reload the R7 engine opens as usual and **Restore draft** below the viewport returns to your work. **Discard** deletes the draft. Use **Save recipe** for a permanent copy.

**Reference** overlays a local PNG, JPEG or WebP. Choose **Move**, drag, then choose **Done**. Adjust scale and opacity to compare silhouettes in a fixed view. The overlay stays out of saved scenes, exports and assistant captures. Supply known dimensions separately.

## Rendering and triangle quality

The status bar reports the active backend. Blood computes face normals, area and triangle shape quality in WebAssembly. WebGPU runs the WGSL angle-weighted smoothing pass when available. Software smoothing handles unsupported devices. WebGL2 draws the scene, with a simplified 2D fallback. Corners share a shading normal only within a connected fan of faces on one object. The fan stops at unpaired edges and folds of 40 degrees or more. Spheres and ellipsoids use their analytic normals. Display normals never move vertices. The updated loft, sweep and revolve examples use more samples to improve curved outlines. Existing recipes keep their own sampling. To improve the silhouette of an older recipe, increase the segment count or add intermediate profile points or loft sections. The GLB exporter uses synchronous CPU smoothing.

Choose **Triangle quality** in the shading menu to see thin triangles in red and nearly equilateral triangles in teal. The minimum includes all visible scene triangles, even when isolating a part. Surface quality does not establish volume mesh quality or validate a structural result.

## Navigate and combine

Use the Scene search above the object list for scenes of five or more objects. Select **Isolate** or press / to frame a single part. Isolation only changes your view. Use **Hide** for objects you want to exclude from exports and solid operations. OMP captures the full visible scene. With focus in the viewport, use V to select, G to move, R to rotate, S to scale, E to edit, B to sculpt and F to fit.

**Combine solids** runs in a local worker. Choose a base and either one tool object or all other visible objects. **Union** adds the volumes, **Subtract** removes the tools from the base, and **Intersect** retains their common volume. Each source shell must face outward. Check the shell count because disjoint parts can remain separate.

- **Fill enclosed cavities** removes sealed voids. Leave it off for hollow designs. GFEM rejects inward cavity shells for volume meshing.
- **Prepare for binary STL** checks the rounded mesh for contacts. It may adjust vertices on affected faces, with a maximum total shift of 0.00003 mm per vertex. The preview reports the measured maximum. Export also checks the decoded STL.
- **Save solid JSON** keeps your scene open. **Use solid** replaces the entire scene, including hidden and unselected objects, with one evaluated mesh using the base finish. Undo restores the source. Save the original recipe before leaving the page.

In OMP Review try “Union every visible part of the bird using base 0, fill enclosed cavities and prepare for binary STL.” Review the result before accepting. The corresponding geometry request is `{"kind":"combine","operation":"union","base":0,"fill":true,"stl":true}`. A zero-based `tool` selects one other object. Operations are `union`, `difference` and `intersection`.

## Scene format

Open a single recipe or a JSON scene with 1–32 objects. Each object holds one non-scene recipe. `active` and `parent` are zero-based indices. Cycles are invalid. Positive XYZ scale, XYZ rotation in degrees and position in mm apply relative to the parent. Sweep a standalone path before adding modifiers or other objects.

```json
{"kind":"scene","active":1,"objects":[
  {"recipe":{"kind":"cylinder","radius":10,"height":20}},
  {"parent":0,"position":[0,0,16],"recipe":{"kind":"sphere","radius":5}}
]}
```

## Recipes

Each object has a `kind` and an optional `name` of up to 120 characters. Use positive dimensions and XYZ triples for 3D points. The first four kinds accept optional `center` (default `[0,0,0]`) and `segments` (8–128, default 32).

| Kind | Parameters |
| --- | --- |
| `cylinder` | `radius`, `height` along Z, centred on the specified point |
| `sleeve` | Outer `radius`, smaller `innerRadius` and axial `height` |
| `sphere` | `radius` |
| `ellipsoid` | `radii` along X, Y and Z |
| `bezier` | 2–64 control `points`, optional `segments` |
| `spline` | 2–256 `points` interpolated by a Catmull–Rom curve, optional `segments` |
| `extrude` | XY `profile` from Z = 0 to `height` |
| `revolve` | `profile` of [radius, Z] pairs rotated around Z, optional `segments` (minimum 3). Use nonnegative radii and avoid isolated contact with the axis. |
| `loft` | 2–128 `sections` with strictly increasing `z` and equal-size XY `profile` arrays. Align corresponding corners. |
| `sweep` | Local 2D `profile`, path `points`, optional `curve` (`polyline` by default, `bezier` or `spline`) and `segments`. **Sweep this path** starts from a curve. |
| `mesh` | XYZ `vertices` and `triangles` of three distinct zero-based vertex indices each |
| `implicit` | 1–64 ordered `shapes`, optional grid `resolution` (12–60, default 32). Bird uses this kind. |

Use a simple polygon of 3–256 points for each profile. Closure is automatic. Paths and revolutions allow up to 2,048 segments. Allow at least one segment per spline or polyline span. For sweeps and revolutions keep the profile point count times the segment count at or below 59,000. Sweeps miter interior corners to preserve the section width. The miter stretch is capped at 4×, and sharper corners produce a warning.

For implicit shapes, set `type` to `ellipsoid` or `box` with `radii` (half extents), `torus` with major `radius` and smaller `tube` radius, or `capsule` with endpoints `a`, `b` and `radius`. All except capsules accept `center`. Start with `union` (the default `op`), then use `union`, `subtract` or `intersect`. Optional `blend` smooths the join in mm. The mesher places vertices on sharp edges and corners and shades each side of a crease separately. Where that would make the surface cross itself, it keeps the plain sampled shape. On rounded blends, the mesher redistributes vertices on the surface and subdivides edges where the normal turns quickly. Smooth surfaces share normals across triangles. If the grid spans opposite walls, the mesher can retry once at higher resolution and reports the change. Check warnings before exporting. Very small features can still disappear on a coarse grid.

### Try a 4 mm wall sleeve

```json
{"kind":"sleeve","radius":16,"innerRadius":12,"height":40,"segments":64}
```

### Cut a through-hole in a block

```json
{
  "kind":"implicit","resolution":48,
  "shapes":[
    {"type":"box","radii":[20,12,6]},
    {"type":"capsule","op":"subtract","a":[0,0,-10],"b":[0,0,10],"radius":4}
  ]
}
```

## Ask OMP

Follow [Assistant setup](ASSISTANT.md), connect OMP and choose **Ask OMP**. **Ask** is read-only. Only OMP in **Review** can call `stage_geometry` while Geometry Generation is visible. Local commands and external MCP clients cannot stage geometry. Start a fresh request if the scene changes during a turn.

For a new design, describe the subject and any constraints you care about. OMP chooses the modeling approach within the available GFEM tools. The starter object is optional context. For revisions, OMP inspects the existing geometry first.

With an image-capable model, attach up to three images or use **Critique / refine · 4 views** to attach Front, Right, Top and Iso as one image. Edit the prompt and check the attachments before sending them to the configured provider.

OMP can propose a replacement recipe or scene, or patch the current scene or pending preview. For example, ask “Make the first object blue and leave the other objects alone.” The corresponding `stage_geometry` arguments look like this.

```json
{"recipe":{"kind":"patch","updates":[{"index":0,"material":{"color":"#2864be"}}]}}
```

Use each index once. A patch preserves source recipes, merges material fields and replaces supplied transforms, parent, visibility or the entire modifier list. Large recipes may appear as object summaries. OMP mesh inputs allow 4,096 vertices and 8,192 triangles each. Inspect the preview locally, then choose **Use geometry** or **Discard**.

## Files and checks

- **Open file** accepts recipe JSON, OBJ surfaces and STL. Imports and downloads are limited to 32 MiB per file. Built geometry allows up to 120,000 vertices and 120,000 triangles with coordinates within ±1e9 mm. Geometry OBJ uses up to 120,000 vertices and input accepts triangle or quad faces. STL allows up to 100,000 vertices. OBJ and STL import as meshes. Skipped OBJ geometry records, such as lines and points, are reported in the status.
- **GLB** saves visible surfaces with finishes in metres, Y up. **Media** uses its own finish and lighting and keeps the shading of implicit surfaces.
- **OBJ** exports triangles or path lines. Save JSON to reopen a path. Paths report sampled length and cannot go directly to Print or STL.
- **Closed** reports a topology check. Inspect shell count and open edges. **Open in Print** sends a surface for further checks including intersections and wall thickness. **STL** requires passing topology and intersection checks before and after binary conversion and rejects vertex loss.

Visible objects remain separate shells. Summed volume can double-count overlaps. Even closed shells can self-intersect or be too thin to print.

## Volume mesh for FEA

1. Choose **Volume mesh** for closed, outward-facing surfaces. Select an isotropic material independently of **Finish**. Set 4–48 divisions along the longest side and choose **Preview mesh**. The limit is 10,000 Hex8 cells and 12,000 nodes.
2. Check stepped boundaries, missing thin features and disconnected regions. The grid samples cell centers. Intersecting surfaces block conversion. Nested shells can create cavities. Adjust resolution or simplify the geometry.
3. Save existing work first. **Replace Project** replaces all current studies with one structural study. Project Undo restores previous inputs, and **Restore previous project** does so even after a reload. Verify material properties, assign supports and loads in **Elements**, and check mesh convergence before relying on results.
