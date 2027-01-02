# Print preparation

Open **Print** or append `#print` to the workbench URL. Use this workspace to orient an undeformed part for fused filament fabrication, inspect its layers and export geometry to a slicer.

## Try the test block

1. Choose **Examples → Print → Test block** and click **Open**.
2. In **Setup**, choose **+Z** and a **0.2 mm** layer height. With a sufficiently large bed, **Checks** should show a 30 × 20 × 10 mm envelope, 6 cm³ of solid volume and 50 layers.
3. Select **+X** to stand the block on end. The height becomes 30 mm and the count rises to 150 layers. Choose **Layer section** and drag the slider or press **Play**. The alternating hatch illustrates infill. Your slicer determines the actual paths.
4. Click **Find orientation**, review **Checks**, then choose **Export 3MF**. Verify the dimensions, placement and supports in your slicer.

## Load your own geometry

Select **Static Structural**, **Project · active part**, **Elements · current mesh**, **Surface Meshing** or **Imported Mesh**, then click **Load part**. Print works on a snapshot. Reload after editing or solving the source. Repairs and design examples leave the source study unchanged.

**Open file** accepts files up to 32 MiB. Check the envelope against a known dimension before continuing.

| Format | How Print handles it |
| --- | --- |
| STL | Reads ASCII or binary and assumes millimetres. Exports binary STL. If rounding changes mesh connectivity, try 3MF. |
| OBJ | Reads surface geometry in millimetres. Triangulate polygons larger than quads before import. |
| 3MF | Converts declared units to millimetres and applies build and component transforms. External object references and required extensions are unsupported. |
| G-code (`.gcode`, `.gco`) | Loads a read-only preview of linear and arc moves after a reference part is present. |

Both geometry exports use the selected orientation, centred on the bed with the lowest point at Z = 0. They omit stresses, printer settings, infill and supports.

## Interpret the checks

**Find orientation** compares six axis directions. It favours build-volume fit, then lower projected support volume, lower height and greater bed contact. Select a direction in **Checks** to inspect an alternative. Overhang angles start at the horizontal plane. Overlapping projections can inflate support estimates.

Export requires a passing mesh audit, a complete intersection check with no detected crossings and a part that fits. Use **Mesh defects** to locate flagged faces. **Repair** merges coincident vertices, removes duplicate and degenerate triangles and corrects winding where possible. **Undo repair** restores the previous geometry. Close holes and resolve remaining intersections or non-manifold regions in a mesh editor. Check disconnected shells for nesting. Inward-facing cavity shells are unsupported.

Review **Thin walls**, **Overhangs** and bed contact even when export is available. Thickness sampling may miss local features. Mass and length estimates assume 1.75 mm filament and approximate the shell and infill. Allow separately for supports, adhesion aids and waste.

## Compare designs and build directions

In **Analysis**, use the results as screening estimates.

- **Interlayer strength** uses a solved **Static Structural** snapshot. Enter measured tensile and shear limits in MPa. At each sample GFEM divides opening tension and shear magnitude by their respective limits and combines the ratios in quadrature. The largest result reaches the assumed limit at 100%. Opposite directions share a layer plane. The comparison holds stresses fixed and leaves stiffness and loads unchanged.
- **Layer cooling** uses the current layer count and thickness. Enter time per layer in seconds, temperatures in °C, diffusivity in mm²/s, expansion in µm/m/K and span in mm. Inputs are independent of the filament preset. **Run thermal screen** estimates end-of-build temperatures, free contraction and bow using one-dimensional conduction and a fixed bed temperature. The model omits restraint, relaxation and subsequent cooling.

- **Printed solid stiffness** builds an orthotropic card for GFEM’s Blood solver. Enter measured in-plane and through-layer properties for your process. Through-layer ν is build-axis contraction under in-plane tension. **Download Elements copy** applies this card to the current single-material linear solid in Elements, independently of the Print snapshot. Open the saved copy in Elements to solve with the new stiffness. Density stays unchanged.

Choose **Stress weighted** under **Setup → Section infill** for a solved Static Structural part. The preview projects surface stresses onto a 32 × 32 grid through the build height. Local hatch density can increase up to twofold. This illustration leaves filament estimates, exported geometry and slicer settings unchanged.

In **Design**, select a method, edit its parameters and click **Generate part**. **SIMP cantilever** runs a SIMP optimization on an 18 × 9 × 9 grid. Clear **Fine grid** for the original 10 × 5 × 5 grid. The cell pitch adjusts to retain the physical span within its limits. The unit load acts on the central end cell, so the loaded area and the fixed layer thickness change with the grid. Compliance describes the density field before thresholding. Changing the density threshold can change the extracted volume and connectivity. The extraction keeps the largest face-connected region and fills sealed voids. **Smooth density surface** interpolates cell-centred densities on a finer grid for preview and export. It retains the original solve. The surface must pass connectivity, topology and intersection checks. When interpolation fails these checks, GFEM keeps the thresholded cell mesh and reports the fallback. Clear the checkbox to inspect that mesh directly. Check that the intended supports and load path survived. **Lattice plate** creates a 3 mm plate with 8 × 4 square holes. With **Use source stress**, higher peak von Mises stress in a source X column produces smaller holes in the corresponding plate column. Check the resulting mesh and analyse the new geometry independently.

## Optimize a web between mounting pads

In **Print → Design**, choose **Optimized web**. Try **Bracket**, **Rotor** or **Bridge**, then click **Generate part**. Orange marks clamped pads and green marks loaded pads. **Checks** reports the measured material fraction and compliance. Return to **Design** to scrub the density history. The slider changes the diagram only. The 3D preview and exports keep the finished solid.

Use **Edit geometry & loads** to paste a JSON brief or open a saved one. This example makes a fork with a central clearance and two load cases.

```json
{
  "size": [108,72], "thickness": 7, "cell": 3, "layers": 2,
  "fraction": 0.36, "minimum": 4.5, "radius": 3, "iterations": 24,
  "pads": {
    "pivot": {"circle":[12,36,12]},
    "upper": {"circle":[99,60,9]},
    "lower": {"circle":[99,12,9]}
  },
  "voids": [
    {"circle":[12,36,5]}, {"circle":[99,60,3]}, {"circle":[99,12,3]},
    {"rect":[72,24,36,24]}
  ],
  "fixed": ["pivot"],
  "symmetry": "y",
  "cases": [
    {"forces":{"upper":[0,-60,0],"lower":[0,60,0]}},
    {"weight":0.4,"forces":{"upper":[0,0,12]}}
  ]
}
```

- Give dimensions in mm from the lower left of the XY plane. Use `rect` with bottom-left X, Y, width and height, `circle` with centre X, Y and radius, or `bar` with two endpoints and a radius.
- The optional `domain` is a union of shapes within `size`. Omit it for the whole rectangle. Named `pads` add protected material. `voids` cut through everything, including pads. Optional `symmetry` mirrors X coordinates (`x`), Y coordinates (`y`) or both (`xy`) about the centre. The grid mask must match.
- List clamped pad names in `fixed`. Each of up to eight load cases distributes each pad's total force [Fx, Fy, Fz] in N equally across its unconstrained nodes. The objective sums compliance times each case's positive `weight` (default 1). The default elastic modulus `E` is 2300 MPa and Poisson ratio `nu` is 0.3. Set them in the brief for the intended material.
- `cell` sets the approximate pitch. Use 4–120 cells along each side, 1–4 `layers` through the depth (default 1) and at most 3,600 Hex8 elements in the box. The 3D solve shares one density through each column. The finished profile has constant `thickness`.
- `fraction` targets 0.05–0.95 of the available area outside pads. After 1–60 SIMP updates, GFEM traces the load paths, trims loose branches, fits tapered ribs and rounds joints. `minimum` sets the rib width before clipping and `radius` controls joint rounding. Clearances can narrow ribs. Width limits can shift the final fraction.

GFEM checks that the result is one closed solid without self-intersections. It samples the fitted profile at the original cell centres and solves again with empty cells removed. Fine bores and thin connections can escape that grid. Review the warnings and reanalyse the exported shape with a finer mesh and realistic restraints before relying on it.

To reproduce a design from the repository root, run the same method with Node. The second argument must name a new directory.

```sh
node tools/print/optimize-web.mjs Rotor rotor-result
node tools/print/optimize-web.mjs fork.json fork-result
```

Each run writes `web.3mf`, a GFEM mesh recipe in `geometry.json`, the editable `brief.json` and a `report.json` with the compliance history, per-case results and fitted measurements.

## Slice and review

For the optional [local slicing CLI](../../tools/print/README.md), use Node 22 or later, a trusted PrusaSlicer executable and a single trusted FFF configuration with text G-code and no post-processing. From the repository root, substitute your local paths to preview the arguments.

```sh
node tools/print/slice.js part.3mf --profile trusted.ini --slicer /usr/bin/prusa-slicer --dry-run
```

The dry run checks paths, configuration and 3MF contents without starting the slicer. It rejects profiles that enable `binary_gcode` and 3MF files that embed slicer settings. Omitting `--dry-run` creates a new job directory, stops the slicer after 600 seconds unless `--timeout` sets another limit, and prints the output path once the file is confirmed to be text G-code with moves. Use `--out-dir` to choose an existing parent directory. The CLI also accepts STL.

Open the resulting G-code in Print to inspect extrusion and travel moves. `G2` and `G3` arcs in the XY plane, given by `I`/`J` offsets or an `R` radius, are drawn as up to 128 segments each. A helical arc appears on the layer at its final height. A bare `G92` zeroes all axes. An invalid arc is skipped, but later moves start from its endpoint. Common heater, fan and status M-codes are ignored. Other unsupported instructions can leave gaps. Warnings about skipped motion come first, and the list ends with a count when more than 16 distinct warnings occur. Timing excludes acceleration and waits. Review the complete toolpath in the slicer before printing. GFEM sends no commands to a printer.
