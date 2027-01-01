# GFEM Mechanical 0.7 workstream audit

The [worklist](../audit/worklist.csv) preserves the 0.4 review of 859 catalog rows, including secondary reviews and original mappings. Filter by **Unsupported** and exclude route **P** to find the **315 mechanics candidates**. Each row counts once under its primary route. The counts measure review work. No vendor identifier is promoted by this audit.

In 0.18 the worklist dropped its empty URL columns and moved 12 rows for point mass, rotary inertia, dashpots, node-to-node gaps and the hybrid 27-node brick to route **V**. Their `audit_note` begins with "Refreshed for GFEM 0.18". The counts below describe the original review.

Start with the [editable cases](../../src/models/advanced-examples.js) and run `node tests/unit/test-advanced-examples.js` from the repository root. The [checks](../../tests/unit/test-advanced-examples.js) show which displacements, reactions, pressures and energies the examples exercise. The tables describe code and test scope. A link identifies a test to inspect or run and carries no claim that the full roadmap gate passed.

## Shared foundations

| Gate | Evidence in this tree | Remaining acceptance work |
|---|---|---|
| G0 Input contract | [Preflight](../../tests/unit/test-contract.js) checks presets and rejects the ignored law, dynamic and tie fields by path. | The [UI suite](../../tests/browser/ui-advanced.cjs) checks rejected edits. Document migration of saved 0.4 cases with a change report. |
| G1 Sparse solve | [Band comparisons and refined lug](../../tests/unit/test-sparse.js) and [native versus WebAssembly](../../tests/native/test-native-elements.cjs) exercise the direct solver. | Establish the proposed scaled tolerances independently. The [benchmark](../../tests/benchmarks/bench-sparse.cjs) times repeated solves and kernel calls. Measure peak memory and large-mesh scaling. |
| G2 Geometry and selections | [Coarse to fine and back](../../tests/unit/test-regions.js) preserves named loads, supports and materials. [Remote load checks](../../tests/unit/test-remote.js) integrate curved patches. | Rotated and mirrored remeshes pass. Certify curved cells beyond sampled Jacobians. |
| G3 Steps and materials | [Continuation](../../tests/unit/test-nonlinear.js), [J2 coupon](../../tests/unit/test-newton.js), [orthotropy](../../tests/unit/test-ortho.js) and [neo-Hookean tangent](../../tests/unit/test-neo.js) cover selected material paths and restart. | Qualify each enhanced or projected nonlinear formulation with its own tangent and recovery tests. |
| G4 Mixed fields | [Local pressure elimination](../../tests/unit/test-mixed.js) and [affine equations](../../tests/unit/test-equations.js) exercise restricted systems. | Small multiplier and elimination fixtures agree on reaction work. The [pivoted kernel](../../native/pivot_tests.blood) accepts small indefinite or nonsymmetric matrices. Large sparse systems and unstable nonlinear tangents remain open. |

## Mechanics candidates

A pilot covers only the behavior named here. Existing examples from other GFEM studies are identified separately. An open route has no qualifying demonstration in this review.

| Route | Rows | Evidence and limits |
|---|---:|---|
| D Dynamics | 9 | Pilot. [Mass](../../tests/unit/test-mass.js), [member inertia](../../tests/unit/test-member-mass.js), [moving supports and damping](../../tests/unit/test-transient.js) and [nonlinear impact](../../tests/unit/test-transient-nonlinear.js). [Independent loads](../../tests/unit/test-load-path.js) and [constrained dynamics](../../tests/unit/test-constrained-transient.js) cover selected histories. [Free vibration](../../tests/unit/test-modes.js) covers small constrained models. See the [0.7 contact and CalculiX checks](CHECKS-0.7.md). |
| R Rigid motion | 13 | Pilot. [Rigid arms and cycles](../../tests/unit/test-equations.js), [stepped constraints](../../tests/unit/test-constrained-steps.js) and [eccentric force and moment transfer](../../tests/unit/test-remote.js). Finite rotation coupling remains open. |
| J Connectors | 14 | Pilot. [Axial bolt cycle](../../tests/unit/test-advanced-examples.js) uses truss free strain and a compression spring. The [link study](../../tests/unit/test-joint.js) checks rotated stiffness. [Bushing2](../../tests/unit/test-bushing.js) checks a six-axis midpoint spring under small rotations. |
| L Surface loads | 20 | Partial. [Continuum pressure resultants](../../tests/unit/test-continuum.js) and [bearing loads](../../tests/unit/test-bearing.js) cover prescribed loads. Follower pressure tangents and reinforcing layers remain open. |
| Q Integration and bending | 12 | Partial. [Hex8I bending](../../tests/unit/test-hexi.js) and [B-bar projection](../../tests/unit/test-bbar.js) cover selected patches. Check spurious modes and stabilization sensitivity for each reduced rule. |
| H Hybrid solids | 49 | Pilot. [Hex27 pressure recovery](../../tests/unit/test-mixed.js) exercises a local mixed formulation. Check cylinder refinement, pressure oscillations and nonlinear consistency separately. |
| B Beams and pipes | 43 | Pilot. [Circular and tubular sections](../../tests/unit/test-sections.js) and [tension-only spring](../../tests/unit/test-interfaces.js). Hybrid trusses, asymmetric sections and pipe-specific responses need separate benchmarks. |
| S Shells | 26 | Pilot. [Shell3 and Shell4 laminates](../../tests/unit/test-laminate.js) and [panel response](../../tests/unit/test-advanced-examples.js). Add thickness sweeps and a pinched-cylinder benchmark. |
| A Cylindrical models | 41 | Existing [axisymmetric tube](../../tests/unit/test-bbar.js) and [3D shaft](../../tests/unit/test-shaft.js) are references. Generalized axial strain, twist and circumferential harmonics remain open. |
| C Contact | 14 | Pilot. [Penalty contact](../../tests/unit/test-pin-plastic.js), [elastic hard contact](../../tests/unit/test-hard-contact.js), [Hertz load profile](../../tests/unit/test-hertz.js) and [Coulomb reversal](../../tests/unit/test-slider.js). The [pin study](../../examples/hard-study.json) shows mesh sensitivity. Local pressure convergence, finite sliding and contact between deformable bodies remain open. |
| I Interfaces | 54 | Pilot. [Scalar spring laws](../../tests/unit/test-interfaces.js) check opening, irreversible damage, unloading, reclosure and work. Distributed gaskets, shear separation and mesh sensitivity remain open. |
| F Far field | 14 | Open. Measure wave reflections against larger finite domains over a specified frequency band. |
| U Substructures | 1 | Open. Compare condensed and full assemblies under multiple loads and establish the modal frequency range. |
| X Specialized motion | 5 | Open. Establish method-specific conservation and diffusion benchmarks. |
| **Total** | **315** | **Primary mechanics routes only** |

## Other catalog decisions

* **P** retains 395 other-physics rows and 41 unsupported rows. The [heat study](../../tests/unit/test-heat.js) provides a separate field example. Coupled procedures need conservation and transfer checks in both directions.
* **V** retains 92 analogues. Consult [coverage](../audit/coverage.csv) for each existing scope restriction and [element fixtures](../../tests/unit/test-element-examples.js) for the corresponding GFEM behavior.
* **M** retains 16 unmapped basis or utility entries. [Shape tests](../../tests/unit/test-shapes.js) verify interpolation, gradients and traces. Each proposed utility still needs a defined operation and acceptance case.

