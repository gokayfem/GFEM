# GFEM Media GLB

Use GLB to inspect the captured geometry and field colors in a glTF 2.0 viewer. The file is self-contained. Charts have no spatial mesh and cannot be exported as GLB.

## What travels with the mesh

- Original model coordinates, triangle surfaces, line segments and particles become glTF primitives. Shared positions can have different colors on adjacent cells. The mesh keeps those vertices separate.
- The exporter rotates GFEM coordinates from Z-up to Y-up as (X, Z, -Y). It converts model coordinates and displacement vectors to metres. Solver geometry defaults to millimetres. SPH particle coordinates use metres. An explicit source worldUnit must be m or mm.
- Vertex colors use the selected six-stop palette, interpolated in sRGB and converted to linear RGB. Gray indicates missing scalar values. The double-sided material uses the viewer's lighting. The image may differ from GFEM's studio rendering.
- Point radii in metres are stored in the custom attribute _RADIUS. Many viewers draw points at a fixed pixel size or omit point and line primitives. The file contains particle centers and does not generate sphere meshes.
- The scene extras record the field, display unit, range, palette, zero-based frame index and count, available time label, source length unit, scale conversion, axis mapping, deformation magnification and selected shape weight. Field units are independent of the model coordinate unit.

## Deformation and time

The base mesh stores rest coordinates. When the selected sample has nonzero displacement, a morph target stores display-scaled displacement. Its default weight is the captured shape multiplier. The effective magnification is the source magnification multiplied by the shape weight. Some viewers show only the base mesh until morphs or animation are enabled.

For one deformable frame with a positive shape weight, a linear animation runs from zero through the captured shape at half duration and back to zero at the selected duration. This is a display interpolation. Field colors stay fixed throughout the cycle. For time histories only the selected frame is included, without a playback animation.

The file excludes camera effects, studio lighting, annotations, section-plane clipping and solver input decks. Keep the original project for analysis or reruns.

## Limits and verification

The exporter accepts up to 1,500,000 expanded vertices across all primitives. At most 40 bytes of binary attributes per vertex are written, plus animation samples and file metadata. The source arrays and the final Blob also consume memory.

Run `node tests/unit/test-media-glb.js` to check chunk layout, geometry, color conversion, bounds, morph animation, selected frames, unit conversion and invalid input handling. Run `node tests/browser/ui-media-sources.cjs` against a current browser build to verify the simulation adapters.
