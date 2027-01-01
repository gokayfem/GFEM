# Rotate or move a structural case

In Project, select an unlinked linear structural study and choose **Rotate / move copy…**.
Enter the new part name, axis direction, right-hand angle in degrees and global
XYZ offset in mm. Rotation is about the world origin, then translation is applied.
For example, +90° about (0, 0, 1) with offset (10, 0, 0) moves (2, 0, 0)
to (10, 2, 0). Use angle zero for a translation. The axis must still be nonzero.

The new part and study contain a snapshot of the selected case, including its
gravity and support conditions. The original mesh, recipe, other cases and
studies stay in place. Node IDs and facet groups retain their order. Scalar
nodal pressure samples retain their values. The reaction moment origin follows
the part. Run the new study to compute its results.

For a rotation R and translation t, positions become Rx + t, including remote
application points. Gravity, force, traction and remote couples rotate by R.
Pressure follows the face normal. A spatial multiplier a + g·x becomes
(a − Rg·t) + (Rg)·x′ in the new coordinates. Partial Cartesian restraints
become local restraints. Local directions rotate with their prescribed
components unchanged. Fully prescribed Cartesian displacements rotate as vectors.

Use isotropic Tet4, Hex8, Wedge6 or Pyramid5 solids. Histories, modal analysis,
contact, obstacles, equation records, added inertia, rotational components and
directional or nonlinear materials are excluded. Use Auto or Sparse when
rotating partial or local supports with a Band or PCG model. Keep coordinates
near the mesh scale to avoid losing precision in node differences and linear
load distributions.

Run `node tests/unit/test-transform-case.js` to check each family against the original
elastic solve. About a fixed world origin the applied moment becomes
RM + t × RF. About a co-moving origin it becomes RM.
