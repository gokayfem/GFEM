# GFEM Media sources

Open the module, choose a result and field, then capture it in Media. Check the
source module's solve status before exporting. Some modules retain the previous
successful result while inputs are being edited. After solving or changing a
selection, capture again to include the new data.

## What each module supplies

| Module | Geometry and field | Time and scale |
| --- | --- | --- |
| Static Structural | Exterior quads of the current solid. Displacement magnitude, selected stress component or bore pressure. Stress uses the chosen element peak or nodal recovery. Setup and blocked cases supply geometry only. | One state at the selected magnification. A signed element peak keeps the sign of the largest absolute sample. |
| Project | Active study and field, including displacement, selected mode, peak von Mises stress, temperature and fluid pressure when available. Field limits use Project view units. Assignments supply geometry only. | Saved displacement, temperature or pressure samples follow the study axis. The project can retain fewer frames than solver steps. A mode is one normalized vector. Peak stresses use the returned result only. |
| Elements | Current solid skin, planar elements, shells, membranes, straight members, subdivided quadratic trusses and ground points. Fields include displacement, mode shape, peak von Mises stress, axial force and contact pressure. | Saved displacement and hard-contact face means use a common range over the history. Other element result fields are final values. A vibration capture uses the chosen mode and phase. |
| Particle Fluids | Fluid particles only, with radius equal to half the scene spacing. Speed, density or pressure where available. Positions are in metres. | A bounded history of recent worker snapshots, up to 96 with a target budget of 24 MiB. Intervals may be uneven. The range covers the captured snapshots. |
| Surface Meshing | The input view supplies source geometry. Result views use the remeshed triangles and quads with face quality from 0 to 1, including when the module is showing direction glyphs. | One surface. No direction glyphs or volume caps. |
| Imported Mesh | Undeformed Hex8 exterior. Each cell uses its maximum displacement magnitude over eight nodes or maximum von Mises stress over eight Gauss points. Setup supplies geometry only. | One state. The range starts at zero and includes interior cells. |
| Dynamics | Deformed exterior with displacement magnitude in µm or von Mises of the cell mean stress in MPa. The response plot selection is separate from this field. | All saved transient frames with a fixed range and selected magnification. Displacements are converted to mm before moving vertices. |
| Thermal | Exterior of the 120 mm bar with nodal temperature from the chosen thermal method. The color range includes any excursions outside the boundary temperatures. | 181 states from 0 through 180 s. The geometry stays fixed. Expansion and restrained force remain module readouts. |
| Plasticity | Coupon with solved nodal motion. Nominal axial stress is the end reaction divided by the original cross section, uniform across the coupon. | Initial state, 40 loading increments and 20 unloading increments. Shape magnification matches the module. The last successful run remains available during edits. |
| Materials | The selected material response curve with the current parameters, including a material library selection. | 181 samples along the model's angle, time or stretch axis. The marker starts at the module cursor. |
| Cyclic Loading | Isotropic and kinematic stress versus strain with the same input parameters. | 404 ordered samples including segment endpoints. The initial marker is at the first negative peak. |

## Interpretation

- A saved frame is a solver or chart sample. Read its label for physical time,
  frequency, strain or increment. Playback by frame index can traverse unequal
  intervals. An orbit or deformation sweep of a single result adds no solver states.
- Project and Elements use the visible whole-cell peel, including newly exposed
  faces. The color range still covers the full model. A cut face has no inferred
  contact pressure. No scalar is assigned to geometry-only regions, and
  selections, assignment colors and probe highlights are omitted.
- Curved facets use the view's shape functions. Project and Elements reduce
  subdivisions uniformly down to two per curved edge if necessary, then stop
  if a sample still exceeds 1.5 million expanded vertices. Members are centerlines.
  The shared indexed-surface converter accepts up to one million triangles.
- Section caps require a solid skin. Planar meshes, shells, mixed member models,
  remeshed surfaces and particles do not request caps. A cap visualizes the cut
  and provides no new interior field samples.
- Materials and Cyclic Loading render as charts at output resolution. They
  have no 3D mesh to export. Changing the chart cursor in Media leaves the
  module cursor unchanged.

## Verification

Run `node tests/browser/ui-media-fe.cjs [path-to-GFEM.html]` with Playwright and Edge
after building the bundle. This exercises Project and Elements histories,
unit conversion, curved and peeled solids, member samples, the two bar
studies and both chart orientations.
