# Working with a custom mesh in GFEM

## Make a region

1. Open **Elements**. Choose a case or open a Gmsh 4.1 ASCII mesh. Check the unit system, material labels, part size and formulation. Set your material in **Properties**.
2. Open **Regions**. The viewport shows the undeformed mesh. Click an exterior facet to toggle it. Orbit and repeat. For planar cells click near a boundary edge. Members without facets use node IDs in **Conditions**.
3. **Grow patch** extends the last selection through adjoining facets. The angle is between adjacent corner normals. Growth stops at changes of named material, non-manifold branches or mismatched edge nodes. Many small turns can wrap around an entire surface. This is a geometric heuristic and does not identify CAD features.
4. Alternatively, use **Add min**, **Add max** or **Add plane** on a global axis. Every facet node, including midsides, must lie within the tolerance. This selects across the whole mesh and can include separate components and hidden facets. **Add from region** adds an existing complete facet set. Check the gold preview, facet and node counts and integrated area. **Undo pick** reverses the last selection change.
5. Give the region a unique name. Choose **Group only**, **Displacement**, **Total force**, **Pressure** or **Traction**. Press **Create region**. A displacement of zero restrains the component. Blank components remain free. Positive pressure acts inward according to the element's normal. A total force applies once across the selected patch. A traction applies per unit area.
6. With a new assignment, the **Conditions** panel opens for further edits. **Undo creation** in Regions is available while the rest of the case remains unchanged. Save the case as JSON to preserve exact mesh membership. An uncommitted gold draft is excluded from Save. Create or clear it before solving, checking, replacing the mesh or switching editors.

Area uses the same quadrature rule as surface loading. A planar boundary uses its thickness and an axisymmetric edge sweeps the full circumference. A folded or wrongly oriented mesh can still give misleading results. Assignment colors match complete named facets. Loads take visual precedence over restraints. Nodal symbols can show through a part.

**Example.** On the lifting lug add **Upper bore** and **Lower bore** through **Add from region**. The combined draft has 32 facets, 80 nodes and about 1,357 mm². Create a group called *Pin bore*. This does not remove the original pressure or create a pin constraint. To replace a load, edit or remove that load in **Conditions**.

## Drafts and replaced models

Elements autosaves edited and imported models, including unapplied JSON edits, in browser storage (IndexedDB). After a reload the default model opens and **Restore draft** below the viewport brings the draft back. Replacing an edited model with an example or another file offers **Restore previous model** in the same place. One earlier model is kept. Sending the model **To Project** clears its draft. Use **Save case** for a permanent copy.

## Check before solving

Open **Check model**. A background worker prepares the case independently. Close the dialog to stop the check. An unsaved JSON edit can be checked without replacing the active case. **Export JSON** saves the full report. The minimum-quality jump uses one-based element numbering in the current mesh.

| Measurement | Meaning and limits |
| --- | --- |
| Components | Groups of elements connected through shared nodes. Separate components can still interact through constraints. |
| Free rigid motions | Rigid-body rank deficit for eligible planar or spatial continuum components with global supports. Uses a dimensionless threshold of 10⁻¹⁰ in a normalized frame. An unchecked value covers mixed kinematics, axisymmetry, equations, local supports or obstacles. A zero count cannot rule out mechanisms. |
| Applied loads | Input-amplitude force and moment about the global origin, including gravity and nodal couples. Radial contributions in axisymmetry cancel around the axis, so only axial force is shown. Expand **Individual loads** to review each source. Linear spatial weights may have no reported unweighted area. |
| Constraint intersections | Overlapping distributed loads add. A load on a directly prescribed coordinate can contribute to the reaction. A warning is a prompt to review intent. |
| Ignored inputs | Warns about inherited section or connector defaults that no element uses, `axisym` mode without planar elements, and repeated node IDs in one explicit load list. Repeated nodes receive the load once. |
| Contact direction | Warns when an obstacle normal points out of its selected faces or runs along them. A valid normal points into the part. |
| Sampled quality | Minimum determinant divided by the product of Jacobian column lengths, and the largest ratio between column lengths. Values below 0.1 or ratios above 50 trigger heuristic warnings. Sampling uses continuum integration points. It cannot prove validity between samples. |
| Linear factorization | Tries the case's stiffness factorization. This can cost about as much as a static solve. No displacement or stress solution is produced. |
| Time histories and modes | Validates required histories, transient initial conditions and selected modal prerequisites. No time advance, eigenproblem or contact iterations occur. Solve can uncover additional failures. |

The load table excludes time factors, thermal or other free strain, prescribed motion, contact reactions and dynamic response. A successful check is limited to the reported scope. Inspect the solved reactions, energy history and contact status, and compare mesh and time refinements before interpreting results.

## Run from Node

```
node src/project/model-check.js examples/lug.json
node tests/unit/test-workbench.js
```

The command writes JSON to standard output. A failed setup or a reported error gives a nonzero exit code. Warnings alone do not fail the command. Programmatic access uses `require('./src/mechanics/elements').inspect(model)`. Invalid preparation throws. Factorization failures appear in `issues`. The same method accepts the runtime used by `solve(model, runtime)`.

The [product assessment](../reports/OVERHAUL.md) includes the outstanding gaps and proposed acceptance tests.
