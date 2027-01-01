# Sealed chamber mesh and time sensitivity

At 720 steps, refining from 8 to 12 divisions per side **reduced mean pressure by 14.58% and increased peak interface motion by 5.97%**. Peak absolute cell pressure changed by only +0.51%. Using that peak alone would miss the sensitivity of the lid response.

Run `node tests/benchmarks/bench-moving.cjs` from the repository root with the matching WebAssembly binary to regenerate [all eight runs](../audit/moving-12.json). Each [chamber](../physics/MOVING-FLUID.md) starts at 0.05 MPa gauge pressure and runs for 216 µs. N divides each 8 mm horizontal edge. All meshes retain the same vertical planes at 0, 2, 4 and 5 mm, giving two fluid layers and one lid layer. This sweep cannot establish convergence through the thickness or resolve lid bending accuracy.

## Horizontal refinement at 0.30 µs per step

| N | Tet4 cells | Peak absolute pressure (MPa) | Mean pressure (MPa) | Peak motion (mm) | Mean motion (mm) | Peak solid energy (N·mm) | Mean solid energy (N·mm) |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 4 | 288 | 0.060028 | 0.016247 | 0.136173 | 0.075684 | 0.037290 | 0.025145 |
| 6 | 648 | 0.071279 | 0.010859 | 0.161992 | 0.080345 | 0.039297 | 0.027732 |
| 8 | 1152 | 0.071800 | 0.008896 | 0.176826 | 0.081234 | 0.040108 | 0.028644 |
| 12 | 2592 | 0.072169 | 0.007598 | 0.187389 | 0.081457 | 0.041124 | 0.029553 |

Peak pressure covers every fluid cell and time sample. Mean pressure averages signed gauge pressure by current fluid volume at each step. Motion is the largest displacement magnitude among shared nodes at each step. Solid energy includes strain and kinetic energy. All time means use trapezoidal integration over the full interval. From N = 8 to 12, mean motion rose 0.27%, peak solid energy rose 2.53% and mean solid energy rose 3.17%.

## Time refinement on each mesh

Doubling the step count from 360 to 720 halves the time step from 0.60 to 0.30 µs. Across all four meshes the largest absolute relative change among the six response columns was 0.0061% (peak solid energy at N = 8). Maximum relative total energy drift fell by a factor of four on every mesh. At N = 12 it fell from 4.97e-5 to 1.24e-5, while the maximum relative interface work defect fell from 6.18e-5 to 1.55e-5. Both use the initial total energy as denominator.

The JSON identifies each comparison by [N, steps]. Percentages use the earlier run as denominator. The benchmark checks that each time refinement changes each response by less than 0.01% and reduces drift by a factor within 0.01 of four. These regression checks apply only to this transient.

## Refinement in all three directions at 0.60 µs per step

Run `node tests/benchmarks/bench-chamber.cjs` to regenerate [the three 360-step runs](../audit/chamber-12.json). Each pair [N, layers] calls `example(N, layers)`. The default [4, 1] is unchanged. The fluid has twice as many vertical subdivisions as the lid. The interface stays at 4 mm and the upper surface at 5 mm. The benchmark checks the respective fluid and lid volumes of 256 and 64 mm³ and verifies the shared interface. N and layers must be integers with N ≥ 2, layers ≥ 1 and 18 × N² × layers ≤ 10,000. The solver also enforces the acoustic time step and cell-step budget.

| [N, layers] | Tet4 cells | Peak absolute pressure (MPa) | Mean pressure (MPa) | Peak motion (mm) | Mean motion (mm) | Peak solid energy (N·mm) | Mean solid energy (N·mm) |
|---:|---:|---:|---:|---:|---:|---:|---:|
| [4, 1] | 288 | 0.060025 | 0.016247 | 0.136170 | 0.075685 | 0.037291 | 0.025145 |
| [8, 2] | 2304 | 0.094221 | 0.008384 | 0.182724 | 0.088984 | 0.035688 | 0.026346 |
| [12, 3] | 7776 | 0.086200 | 0.005970 | 0.208480 | 0.092475 | 0.036716 | 0.026802 |

| [N, layers] | Final mean pressure (MPa) | Acoustic limit (µs) | Minimum J | Max relative energy drift | Max relative work defect |
|---:|---:|---:|---:|---:|---:|
| [4, 1] | 0.007886 | 3.127 | 0.98266 | 3.47e-5 | 3.99e-5 |
| [8, 2] | 0.002959 | 1.563 | 0.96413 | 8.36e-5 | 1.32e-4 |
| [12, 3] | −0.000868 | 1.042 | 0.95337 | 1.29e-4 | 1.90e-4 |

**The response remains mesh-sensitive.** From [8, 2] to [12, 3], mean pressure fell 28.80%, peak motion rose 14.10% and mean motion rose 3.92%. Peak absolute pressure rose 56.97% on the first refinement and fell 8.51% on the second. Even the sign of the final mean gauge pressure changed. Peak and mean solid energy rose 2.88% and 1.73% on the last refinement. The small energy and work errors show good balance over 216 µs. They do not establish spatial convergence. The earlier time refinement covered only single-layer lids.
