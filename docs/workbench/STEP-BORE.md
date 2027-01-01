# Editable Hex8 plate from STEP

Run locally with Python 3, its Gmsh module (OpenCASCADE enabled), and Node.js on PATH. Run the helper from the repository root. The input must be a standalone millimetre STEP file with explicit SI declarations, up to 32 MiB.

```sh
python tools/cad/gfem-bore.py plate.step plate.json
python tools/cad/gfem-bore.py placed.stp centered.json --recenter --hoop 48 --radial 5 --axial 3
python tests/native/test-gfem-bore.py
```

Use a new JSON filename in an existing local folder with hard link support. The helper stages and validates a Project before publishing it exclusively. Open it with Project > Open. The project contains one editable bore recipe and a structural study. Review the placeholder Plate material and add supports and loads. The Bore group follows radius edits. The other groups are Xmin, Xmax, Ymin, Ymax, Zmin and Zmax.

## Geometry and placement

Export a single axis-aligned rectangular solid with a centered circular through hole along Z. Its lower face must be centered at (0,0,0) mm within 1e-7 mm on each axis. Use --recenter to allow translation. The JSON report and model notes record the translation applied to STEP coordinates. No rotation or off-center bore correction is performed.

Recognition requires six planar faces, one cylindrical wall, two full circular rims and otherwise straight edges. Vertex extents give the plate dimensions and rim circumference gives the radius. The helper checks the rim centers and radii within 1e-7 mm, individual face areas and volume within 1e-9 relative tolerance, then intersects the STEP solid with an independent OpenCASCADE box-minus-cylinder reconstruction. The sum of the two volume discrepancies from the intersection must be within 1e-9 of the smaller of the plate material and hole volumes. This conservative check can reject geometrically similar exports with split faces, spline surfaces or loose tolerances. For general tetrahedral import see [CAD import](CAD-IMPORT.md).

## Mesh resolution

The report describes the original CAD volume and comparison in cubic millimetres. Hex8 elements approximate the round wall with flat facets. Check convergence as you increase hoop divisions. Defaults are 32 around the hole, 4 radial layers and 2 through thickness. Use a multiple of four of at least 8 around the hole and positive whole layer counts. The mesh generator allows up to 10,000 cells and 12,000 nodes.
