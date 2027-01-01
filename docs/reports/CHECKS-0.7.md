# Mechanical checks for GFEM 0.7

The [verification log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.7.txt) records numerical tests and the browser checks in Edge. Agreement across native and WebAssembly builds tests portability. The independent comparisons below have a narrower purpose. No measurements from a physical assembly were used.

## Pin reaction and pressure

Choose **Elements → Hard pin · local refinement**. The crown field sets a target edge size around the contact zone. The bulk cap limits that size elsewhere. Gmsh regenerates the whole domain for each pair, so even the surface triangulations may differ. Each case uses the same steel lug, rigid cylinder, 0.10 mm clearance, elastic response, fixed reference normals, frictionless hard contact and 0.12 mm downward travel at the base. The initial gap uses the nominal bore radius. Each run goes directly to the final load.

| Crown / bulk (mm) | Tet10 cells | Vertical force from pin (kN) | Crown strip mean (MPa) | Peak sample (MPa) |
|---|---:|---:|---:|---:|
| 6 / 16 | 795 | 16.962 | 157.99 | 1422 |
| 4 / 16 | 904 | 16.579 | 154.53 | 1099 |
| 3 / 16 | 1019 | 16.528 | 154.23 | 952 |
| 2.5 / 16 | 1092 | 16.522 | 154.20 | 1185 |
| 2 / 16 | 1299 | 16.475 | 153.73 | 1155 |
| 2 / 10 | 1647 | 16.338 | 152.45 | 1169 |
| 2 / 8 | 2282 | 16.298 | 152.08 | 1032 |

All seven models met the 10⁻⁸ mm complementarity tolerance at the sampled points. The strip value divides summed compressive normal force within 3 mm of the crown on either side by the nominal 108 mm² strip area. The last two meshes differ by 0.24% in vertical reaction and about 12% in peak pressure. Changes between two meshes are not error bounds. Individual multipliers can be nonunique. These samples do not certify the gap between stations, physical yielding, pin compliance or mesh convergence.

[Full data](../../examples/local-study.json) include active area, area-weighted pressure statistics and force imbalance. Regenerate the meshes with `python examples/lug.py --local` using Gmsh 5.0.0. Run `node tools/validation/local-study.cjs` to repeat the checks with the supplied meshes. Run `node scripts/build-web.js` to embed updated data.

## Contact solver and timings

Sparse contact compliance now solves up to 24 right-hand sides in one Blood call. On large frictionless patches, the solver adds the deepest violations per face first and retests every station. If projected sweeps stall on a large constraint set, a truncated preconditioned conjugate-gradient step adjusts the positive forces. It stops at the first zero force. The solver reconstructs gaps and checks complementarity and equilibrium before reporting success. This acceleration applies to frictionless constraints only.

The [timings](batch-timings.json) measure total solve time under Node.js, including assembly and recovery, with one warmup and five interleaved measurements per version. On the 1,543-cell mesh the median fell from 1,253 to 738 ms. This 1.70× speedup applies to the measured final-load run on this machine. The benchmark asserts identical displacement, reaction and history arrays. Repeat with `node tests/benchmarks/bench-contact.cjs PATH_TO_GFEM_0.6`. The [known-force test](../../tests/unit/test-contact-accel.js) also checks nearly dependent constraints and release to zero.

## Natural frequencies

Run `node tools/validation/compare-modes.cjs PATH_TO_CCX` to compute the [first six modes](modal-comparison.json) of a steel cantilever in GFEM and CalculiX with SPOOLES. Both codes use identical nodes, material and clamp. MAC is the squared normalized inner product of all nodal translations. A value of 1 means proportional shapes, including a possible sign reversal.

| Bricks along the beam | GFEM / CalculiX | Largest relative frequency difference | Lowest MAC |
|---|---|---:|---:|
| 4 | Hex8 / C3D8 | 0.0000342% | >0.999999999 |
| 8 | Hex8 / C3D8 | 0.0000498% | >0.999999999 |
| 4 | Hex8I / C3D8I | 6.50% | 0.99766 |
| 8 | Hex8I / C3D8I | 2.53% | 0.99977 |

Standard-brick agreement is consistent with CalculiX output rounding. The first frequency drops from 1,465 to 1,141 Hz when the mesh doubles. Both codes can therefore agree on a discretization with substantial bending error. GFEM's enhanced brick statically condenses internal displacement modes and uses the standard consistent nodal mass. Its enhanced frequency results differ from CalculiX. The script separately checks for increases beyond the observed deviations. It does not establish enhanced-element equivalence or attribute the discrepancy to a single cause.

The eigensolver is limited to 256 free degrees of freedom and 32 requested modes. It requires positive definite reduced mass and stiffness. It excludes free bodies, prestress, contact and damping. Shape amplitude and animation speed are illustrative. See the [modal tests](../../tests/unit/test-modes.js) and [bushing tests](../../tests/unit/test-bushing.js) for analytical checks.
