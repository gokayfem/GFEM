# Sparse natural frequencies

The comparisons below describe the default nodal inertia. GFEM 0.12 adds [dynamic Hex8I inertia](MODAL-MASS.md) with [fresh CalculiX checks](../reports/DYNAMIC-CHECK.md).

Use the separate `GFEMSparseModes` worker API or Node to request low modes above the standard 256-coordinate dense analysis limit. The ordinary Elements modal solver is unchanged.

```js
const S = require('./src/studies/sparse-modes')
const {model, options} = S.example()
const r = S.run(model, options)
console.table(r.modes.map(({frequency,residual})=>({frequency,residual})))
```

The example uses 32 standard Hex8 cells along a 120 × 24 × 16 mm cantilever with a fixed root and 384 free coordinates. This intentionally coarse cross-section demonstrates extraction. Refine the physical mesh before interpreting frequencies.

## Inputs and outputs

Use an unloaded, linear Elements model. Density is in tonne/mm³, displacement in mm and time in seconds. Supports and affine equations must be homogeneous. Remove imposed eigenstrains, loads, gravity, contact, modal prestress and time histories. Both reduced mass and stiffness must factor as positive definite. Free-free modes, instability, damping and complex modes are outside this study.

| Option | Default | Allowed |
| --- | --- | --- |
| count | model.modal.count or 6 | 1–32 and at most the free dimension |
| tolerance | 10⁻⁷ | 10⁻¹² to 10⁻⁵ for the relative residual |
| maxIterations | 80 | 1–200 |
| subspace | larger of 2 × count and count + 10, capped by free dimension | count to 64, bounded by free dimension |

The result contains ordered `modes` with frequency in Hz, angular frequency in rad/s, eigenvalue in s⁻², relative residual, three translational effective masses in tonnes and six-component nodal shape rows `U` in Elements order. Shapes are mass normalized. Their sign is arbitrary and they do not predict physical motion amplitudes. The top-level U is the first shape. `curves` uses one-based mode numbers, `convergence` records maximum requested residual per iteration, and `totalMass` includes fixed-node couplings in each base translation.

## Computation and interpretation

The study reuses Elements preparation and the sparse symmetric solver. After testing the full reduced mass factorization, it factors reduced stiffness once. Deterministic trial vectors satisfy the homogeneous constraints. Each block update solves K y = M x, reorthogonalizes twice in the mass metric, and projects K and M onto the resulting subspace. The existing dense Blood kernel solves this small generalized eigenproblem. Reconstructed Ritz vectors are checked with fresh full matrix products projected onto the free coordinates.

The residual is ‖Ku − λMu‖₂ / (‖Ku‖₂ + λ‖Mu‖₂) on those coordinates. The largest absolute entry of UᵀMU − I must be at most 10⁻⁸. Failure returns an error without partial shapes. These checks do not certify that no lower eigenvalue was missed. Include entire clusters, increase subspace or iteration count, repeat on a refined mesh and compare independent references. Individual vectors may rotate within a repeated eigenspace. Compare subspaces or summed effective masses in that case.

Existing mesh, graph and sparse factor limits apply. Block width times active dimension is limited to 2 × 10⁶, requested modes times nodes to 250,000. The iteration work estimate is capped at 6 × 10⁹ across block solves, matrix products and orthogonalization. A larger block can converge faster and consume more memory.

Run `node tests/unit/test-sparse-modes.js`. [Tests](../../tests/unit/test-sparse-modes.js) compare the dense solver on a smaller beam, tied inertia and repeated modes, then exercise the 384-coordinate example. Three identical fixed-free Truss2 bars provide a 768-coordinate check with triply repeated eigenvalues. For unit element length and E/ρ = 1, the discrete consistent-mass reference is λ = 6(1 − cos θ)/(2 + cos θ), θ = (2j − 1)π/(2n) for n cells per bar. The test integrates the modal cross masses independently and checks rejection of unsupported and unconverged cases.

## Independent CalculiX 2.24 comparison

The following commands regenerate the [original 24 dense comparisons](../audit/ccx-dense-11.json) and the [96 sparse comparisons](../audit/ccx-sparse-11.json) with the installed Windows executable. The sparse report records its version and SHA-256 checksum.

```sh
node tools/validation/compare-modes.cjs PATH_TO_CCX ccx-dense-11.json
node tools/validation/compare-sparse-modes.cjs PATH_TO_CCX ccx-sparse-11.json
```

[The comparison script](../../tools/validation/compare-sparse-modes.cjs) writes independent CalculiX input decks for identical nodal coordinates, connectivity, density, elastic properties and clamped root. It reads the printed frequencies and all nodal displacement triples. The primary comparison pairs the first six modes by ascending frequency. Frequency discrepancy is |f / f_CCX − 1|. MAC is the squared dot product of the two nodal vectors divided by the product of their squared norms. It ignores vector sign and amplitude. It uses no mass weighting. The report also identifies each vector’s highest MAC among the requested reference modes.

For the standard **384-free-coordinate Hex8 example**, the 256-coordinate dense limit is exceeded. The sparse study used 16 trial columns and six block iterations. Its largest projected residual was 2.59 × 10⁻⁸. Against CalculiX C3D8 the largest relative frequency difference was 3.03 × 10⁻⁷ or less and the smallest MAC exceeded 0.9999999999999. Printed reference precision limits this comparison.

| Mode | GFEM Hz | CalculiX Hz |
| ---: | ---: | ---: |
| 1 | 1015.56002 | 1015.56 |
| 2 | 1451.45908 | 1451.459 |
| 3 | 5902.76660 | 5902.767 |
| 4 | 6227.48191 | 6227.482 |
| 5 | 7854.89368 | 7854.894 |
| 6 | 10848.59328 | 10848.59 |

Across all eight Hex8 meshes the largest relative discrepancy remained below 4 × 10⁻⁷. The original 24 comparisons cover both formulations at four and eight axial cells, with six frequencies each. Sparse and dense GFEM frequencies on these 24 rows agreed within 4.5 × 10⁻¹² relative. The original maximum discrepancy against CalculiX was 6.502% for the enhanced formulation.

### Enhanced bricks and mesh sensitivity

[GFEM Hex8I](../../native/hexI.blood) uses condensed internal amplitudes and a [consistent nodal mass](../../src/solver/mass.js). Treat C3D8I as a separate enhanced formulation. Their agreement depends on refinement direction. The table reports maximum same-rank frequency discrepancy and minimum same-rank MAC over six modes.

| Cells X × Y × Z | Free coordinates | Max discrepancy | Min MAC |
| --- | ---: | ---: | ---: |
| 4 × 1 × 1 | 48 | 6.502% | 0.997659 |
| 8 × 1 × 1 | 96 | 2.525% | 0.999771 |
| 16 × 1 × 1 | 192 | 2.104% | 0.999756 |
| 32 × 1 × 1 | 384 | 2.269% | 0.999344 |
| 64 × 1 × 1 | 768 | 14.119% | 0.166184 |
| 8 × 2 × 2 | 216 | 1.749% | 0.999875 |
| 16 × 4 × 4 | 1200 | 0.445% | 0.999992 |
| 24 × 6 × 6 | 3528 | 0.198% | 0.999998 |

Refining all three directions reduced the discrepancy in this sequence. Refining only along X produced a poor sixth-mode pairing on the 64 × 1 × 1 grid. The sixth GFEM mode at 10782.50 Hz differed from CalculiX mode six at 9448.43 Hz, with low shape agreement. Among 32 requested CalculiX modes its strongest correlation was mode 18 at 10593.97 Hz, MAC 0.900 and frequency discrepancy 1.780%. That partial match does not establish equivalence or explain the extra modes. This case should be flagged for further formulation and mesh investigation. Compare mode shapes on cross-section-refined meshes before using the frequencies. All comparisons assess these discrete problems only.

Replace `PATH_TO_CCX` with the path to your local CalculiX executable. Run from the repository root.
