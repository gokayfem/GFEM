# GFEM 0.10 engineering assessment

This assessment records the 0.10 baseline. See [GFEM 0.11](../workbench/PROJECT.md) and [GFEM 0.12](RELEASE-0.12.md) for implementation status, workflows and remaining tests.

**Recommendation.** Build a shared body, region and study model next. A user can already solve a complicated conforming mesh. The fragile step is keeping the same physical model when its geometry, mesh, material or study changes. A lost patch or changed unit can produce a well-balanced solution to the wrong problem.

The baseline is the distributed GFEM 0.9 source. This review compares local release trees, follows the browser and numerical paths, and records the changes verified in 0.10. It is a product-wide assessment with targeted implementation. It does not certify every solver path or reproduce the full commercial catalogs. PINNs remain outside this work.

## What can I do today?

- For a **custom mechanical part**, make a conforming Gmsh mesh with named bodies and boundary groups. For one millimetre STEP solid, the external [STEP helper](../../tools/cad/step-mesh.py) is one route. Open it in **Elements**. Replace illustrative material properties, assign supports and loads, inspect the model, solve and check refinement.
- For **fast parametric work**, choose **Static Structural**. Here dimensions, regions and load choices follow the selected part. The JSON dialect and material units differ from Elements.
- For **transients, contact or modes on your own mesh**, use Elements. The Dynamics tab is a beam demonstration. Thermal is a fixed bar. Particle Fluids and Surface Meshing have their own cases and limits.
- For quick lookup open **Study guide** in the title bar. It maps 26 tasks to workspaces and lists what remains unavailable. [Task data](../../web/assets/tasks.json).

## Delivered in 0.10

| Change | What it protects or enables |
| --- | --- |
| [Named regions](../../web/ui/region-editor.js) | Multi-pick exterior facets, grow from a seed by adjacent normal angle or select a coordinate plane. Count facets and nodes, measure area, set pressure, traction, total force or displacement, and save the exact membership. |
| [Model Check](../../src/project/model-check.js) | A cancellable worker prepares the same local kernels and constraints as Solve. It reports component counts, rigid-motion screening, load-by-load resultants, combined force and moment, overlapping loads, loads on directly fixed coordinates and sampled mesh quality. It attempts factorization for linear statics. |
| [Input handling](../audit/LOADS.md) | Reject unsupported fields and offsets, ineffective restraints and imposed motion on an empty flange-hole set. Screen invalid time histories, initial states and modal counts. Retain the last case and solution after a rejected remesh. |
| [Solver repairs](../audit/MECHANICS.md) | Added equation-level convergence checks for loaded and just-unloaded coordinates. A large unrelated support reaction no longer hides a smaller load in the regression. Check initial velocity on prescribed motion. |
| [Geometry repairs](../audit/GEOMETRY.md) | Preserve valid shell splitting on warped and concave quads. Use full facet membership for assignment colors. Keep selection on the reference shape during modal viewing. |
| [Other physics repairs](../audit/PHYSICS.md) | Flag out-of-range temperatures in the fixed bar. Reject fluid steps too small to advance a restart clock. |

## Most important missing parts

These are development priorities. The acceptance tests are proposed, and the dependencies determine their order.

| Order | Deliverable | Missing work and dependencies | Acceptance test |
| --- | --- | --- | --- |
| 1 | One versioned project | Share body and region identifiers, units, coordinate frames, material conditions, load cases and study dependencies. Keep adapters for old case files. Store input revision with each result. Add autosave, undo and schema migrations. | Reopen a two-material part in two studies. Edit an affected region, invalidate only dependent results, then undo. Changing units must preserve mass, load wrench, stiffness and displacement. A failed migration must leave the file untouched. |
| 2 | Complex assemblies and meshing | STEP assembly import, healing, parts and instances, booleans, local size fields, mapped or swept meshes, boundary layers, cell sets, hide/isolate, feature selection and remesh transfer preview. Needs stable identities from step 1. | Edit a pin diameter in a lug assembly. Regenerate three meshes and verify volume, materials, affected facets, resultant and support count. Deleting a bore must block its orphaned assignment. |
| 3 | Study setup and equilibrium | Reusable load cases, spatial fields, local frames, time functions, follower loads, joints and constraint conflict diagnostics. Separate applied, contact, inertia and equation forces in the reaction ledger. | Recover force and moment around two origins for a model with an eccentric remote load, gravity, local constraints and two independent histories. Rotate the assembly and repeat. |
| 4 | Material data and constitutive laws | Store temperature, rate and direction explicitly. Fit test curves, define extrapolation policy and verify consistent tangents. Add cyclic hardening, viscoelasticity, creep, finite-strain plasticity and failure models one law at a time. | Recover published coupon curves and unloading work. Check a numerical tangent, rotation invariance and dissipated energy. Reject out-of-domain states unless a policy is explicitly selected. |
| 5 | Nonlinear contact and dynamics | Deformable pairs, finite sliding, follower-load tangents, explicit dynamics, adaptive time stepping, restart, prestress, buckling and postbuckling. Needs state transfer and independent equilibrium from steps 1–4. | Two deformable bodies exchange equal and opposite impulses. Refine space and time separately. Compare friction work, penetration, energy, restitution and restart equivalence with independent references. |
| 6 | Scale and validation | Sparse modal extraction, preconditioned iterative and indefinite solvers, result streaming, memory budgets, automatic mesh/time studies, calibrated error estimates. Benchmark CPU first and profile before GPU work. | Record error, peak resident memory, assembly, factorization, solve and rendering times separately for three sizes. Compare modes and reactions against CalculiX and analytical solutions. Publish adverse results alongside successful runs. |
| 7 | General thermal and multiphysics | Thermal fields on arbitrary meshes with boundary fluxes, radiation and interfaces. Couple temperature to material state. Develop moving boundaries and conservative fluid–structure coupling as a separate study. | Pass conduction benchmarks and mesh refinement on a perforated part. Then check energy and interface work on a deforming fluid-filled structure. |

**In parallel** maintain operator-specific regression tests, clean build instructions, accessibility and keyboard checks, benchmark provenance and a release pipeline. See the [license](../../LICENSE) for the original GFEM code. Third-party material cards retain their individual notices. Native portability and reproducible builds need testing before a wider release.

## Hard limits and evidence

- **Elements** accepts at most 12,000 nodes, 10,000 elements and 10 million local matrix entries. Symbolic fill, factors and histories have additional limits. The dense modal limit is 256 free coordinates. A renderable surface can exceed the destination solver's budget.
- **Element coverage** includes 32 types with 42 base static formulations and 3 mean-dilatation variants. The older [vendor mapping](../audit/coverage.csv) indexes 859 identifiers. 92 are analogues, 356 unsupported, 395 other physics and 16 unmapped. These describe a specific historical comparison. They are neither a completeness percentage nor 859 independent algorithms.
- **Material coverage** includes 431 engineering solid records, 1,181 zero-temperature crystal estimates and 207 liquid states. See [the material guide](../../materials/LIBRARY.md). Profile data, hardening curves and failure criteria cannot be inferred from elastic constants.
- **Architecture** uses Blood kernels with JS orchestration and some JS formulations. WebGL handles rendering. A Windows CLI and DLL were bundled with 0.10 and are now [built locally](../GUIDE.md#verify-and-rebuild). The mixed native workflow also requires Node and Koffi. The 0.10 changes use the existing Blood binaries. No new native port or hardware acceleration is claimed.
- **Independent comparison** reran 24 modal comparisons on identical four- and eight-brick meshes. The largest Hex8 frequency difference was below 0.00005%. Hex8I differed by 6.50% and 2.53% respectively. The standard first frequency changes substantially on refinement. Agreement between codes does not establish mesh convergence. [New results](../audit/modal-comparison.json) · [Model and prior comparisons](CHECKS-0.7.md).
- **Thermal caution** includes a recorded 18.15 °C node on a 20–120 °C low-diffusivity bar. The warning exposes the discretization error. The underlying temperature solution remains unchanged.

## Review and test record

### Standards

Three issues were found in review of the local changes. A duplicated modal limit omitted the free-coordinate check, transient inspection missed malformed initial states, and the modal viewer magnified the draft selection. Model Check now shares the modal eligibility and transient initialization functions. Assignment views use zero deformation.

### Spec

Three issues were found against the requested workflows. Initial support motion could pass inspection and fail at Solve, unsaved regions could be discarded on replacement, and older documentation still described single-facet editing. Initial conditions now share checks, mesh replacement is blocked while picking, saving identifies excluded draft facets, and the new workflows are documented. The full engineering roadmap above remains open.

Three findings per review axis. The highest-impact shared issue was disagreement between inspection and Solve on transient initial state.

[Node and native checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.10.txt) · [Browser checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.10-browser.txt) · [Workbench tests](../../tests/unit/test-workbench.js) · [Scope of model inspection](../workbench/WORKBENCH.md)

Detailed reviews cover [geometry](../audit/GEOMETRY.md), [loads](../audit/LOADS.md), [mechanics](../audit/MECHANICS.md) and [other physics](../audit/PHYSICS.md). Verification applies to the named cases. In particular, none of these checks guarantees acceptable error on an arbitrary mesh, a validated constitutive calibration or a stable nonlinear solution.
