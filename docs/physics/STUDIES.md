# Transient Hex8 studies

Run these commands from the repository root using Node.js 22 or newer. Choose a fresh directory for each run. The first command writes the built-in Gmsh example and refuses to replace an existing file.

```sh
node -e "require('fs').writeFileSync('example.msh',require('./src/io/msh').demoMSH,{flag:'wx'})"
node tools/cli/study.js example.msh examples/study.json example-run
node tests/unit/test-study.js
```

Open example-run/study.pvd in ParaView. Use Warp By Vector with displacement_mm and color by vm_max_gp_MPa for the maximum von Mises stress over the eight Gauss points of each cell. Frames include nodal velocity, acceleration, applied forces and support reactions in original mesh order.

## Configuring a run

Use `node tools/cli/study.js mesh.msh params.json new_output_directory`. Match region and surface names exactly. Coordinates are in mm, time in seconds, forces in N and stress in MPa.

- Each material is [E, Poisson ratio, 0, density]. Density must be positive in tonne/mm³. Multiply kg/m³ by 1e−12.
- Each support selects a surface by side. Its motion uses 0 for a fixed component and null for a free one in XYZ order. Restrain all rigid modes of every component.
- Each load selects a surface by side. Its params are [mode, x, y, z, offsetX, offsetY, offsetZ]. Mode 0 uses x as inward pressure. Mode 1 specifies traction in MPa, 2 total force, 3 force with offset in mm from the surface centroid, and 4 a pure moment in N·mm.
- Set dynamic.dt in seconds, steps as the number of intervals and stride as the frame interval in steps. Both endpoints are saved. Supply one curve per load in matching order. Each curve starts at [0,0] and ends at [steps, multiplier]. Intermediate integer step indices must strictly increase. Multipliers interpolate linearly at every step. Any other field inside dynamic is rejected.

The undamped small-strain solve uses consistent mass and average-acceleration Newmark from rest. Supports stay fixed and eigenstrain must be zero. Refine the time step and mesh to check accuracy. The example applies two successive pulses over a 1 ms simulation.

## Checks and limits

balance.csv reports cumulative work from step-averaged nodal forces, kinetic and strain energy, their sum minus work, the free residual norm, and summed reactions. Reactions include inertia and subtract directly applied support forces. Each saved frame checks energy and equilibrium at a relative tolerance of 1e−7 against cumulative absolute work contributions and the sum of absolute force terms respectively, with scale floors of 1e−12.

The CLI limits mesh and JSON files to 16 MiB and 1 MiB. In addition to imported mesh limits, studies allow 100,000 steps and 1,000 frames. For N displacement degrees of freedom, W band width and E cells, N × (steps + 1) must fit 3 million entries and its product with W must fit 200 million. Frames × (N + 4E) must fit 500,000. A failed export removes the frames and directory it created. An interrupted process may leave partial frames. The collection file is written last.
