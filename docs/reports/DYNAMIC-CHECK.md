# Dynamic Hex8I compared with CalculiX 2.24

The [dynamic mass option](../physics/MODAL-MASS.md) reproduced the order of all 36 modes checked against C3D8I. The largest relative frequency difference was 4.035 × 10⁻⁷ or less, consistent with the precision of the printed frequencies. Every same-rank nodal mode shape had a modal assurance criterion (MAC) above 0.99999999999995.

The test uses a 120 × 24 × 16 mm steel cantilever with the entire x = 0 face fixed in translation. Both solvers receive the same nodes and connectivity, E = 210000 MPa, ν = 0.3 and density 7.85 × 10⁻⁹ tonne/mm³. Each row compares frequencies in ascending order. The nodal baseline uses the first six modes on each mesh.

| Cells along x, y, z | Dynamic free coordinates | Dynamic modes | Dynamic first frequency (Hz) | Max dynamic relative difference | Max nodal relative difference |
|---|---:|---:|---:|---:|---:|
| 8 × 2 × 2 | 312 | 6 | 936.423 | 3.2443 × 10⁻⁷ | 1.749% |
| 16 × 4 × 4 | 1968 | 6 | 928.652 | 3.0848 × 10⁻⁷ | 0.445% |
| 24 × 6 × 6 | 6120 | 6 | 926.281 | 6.3999 × 10⁻⁸ | 0.198% |
| 64 × 1 × 1 | 960 | 18 | 922.129 | 4.0344 × 10⁻⁷ | 14.119% |

## Why the shape check matters

On the 64 × 1 × 1 mesh the nodal sixth frequency was 10782.50 Hz. Its MAC with the sixth CalculiX mode was only 0.166. The strongest match among 32 reference modes was mode 18 at 10593.97 Hz (MAC 0.900). The 14.119% difference at rank six therefore compares dissimilar shapes. With dynamic inertia, mode six was 9448.428 Hz and matched CalculiX mode six. On all three meshes with transverse refinement the nodal shapes retained their rank, with minimum MAC 0.999875 rounded to six decimals.

For each GFEM mode the script evaluates (uᵀv)² / [(uᵀu)(vᵀv)] against each printed reference shape, using all three translations at every vertex without mass weighting. It checks 12 reference shapes on each transversely refined mesh and 32 on the 64-cell mesh. Internal amplitudes are excluded from this shape comparison.

## Reproduce

Run from the repository root with Node.js and a local CalculiX executable supporting SPOOLES.

```sh
node tools/validation/compare-dynamic.cjs PATH_TO_CCX ccx-dynamic-12.json
```

The script generates fresh decks in temporary directories. The [recorded results](../audit/ccx-dynamic-12.json) include the executable hash, solver settings, residuals, same-rank comparisons and strongest shape matches. Relative difference is |f / f_CCX − 1|. The dynamic checks require matching rank, relative difference below 10⁻⁶ and MAC above 1 − 10⁻⁸. Both runs require residuals at most 10⁻⁷.

These comparisons cover affine rectangular bricks in undamped, linear free vibration. The first frequency changes by about 10 Hz across the three transversely refined meshes despite agreement between codes at each resolution. Continuum accuracy, distorted cells, transient response and internal displacement fields remain outside this check.

Replace `PATH_TO_CCX` with the path to your local CalculiX executable. Run from the repository root.
