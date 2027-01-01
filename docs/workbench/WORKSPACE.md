# GFEM workspace

[Open the rotor study](https://gokayfem.github.io/GFEM/#rotor) · [Open Static Structural](https://gokayfem.github.io/GFEM/) · [Project guide](PROJECT.md)

## Inspect a model and change a load

1. In **Project**, select a study. Under the active part, **Mesh** lists element types and counts. **Named selections** lists groups from that model. Use the magnifying glass beside **Model outline** to filter the active items and study names.
2. In a structural study, select a load or support in the outline. In the **Assignments** view you can also click an exterior face belonging to a named group. Where more than one assignment matches, choose one in the inspector. A gold highlight identifies the scope. The displayed node count is the number of distinct nodes.
3. Open **Edit load values**. The active load drives the scope preview. Vector fields show a magnitude. For traction with a spatial multiplier, the magnitude shown is the base value. A distributed force is a total. Each selected node receives the full value of a nodal load.
4. Choose **Edit support** on an existing support. Enter zero to fix a component, leave it blank for free motion, or prescribe a displacement in millimeters or a rotation in radians. Local coordinates are labeled. Contradictory restraints are rejected.
5. **Apply changes** updates either the selected load case or the part defaults. Other studies using that input share the change. Use **Capture load case** before editing to preserve the defaults. **Cancel**, **Back** or **Escape** discards changes that have not been applied.
6. **Run study** updates the result. Choose a field under **Solution** to display it. The status bar shows mesh counts and the structural unit system. **Messages** opens a dock with the latest 200 entries for the current session. Save the project to retain inputs.

The draft direction symbol shows the direction of a uniform global vector. Its length does not indicate magnitude. No single arrow is shown for spatial multipliers, pressure or pure moments. Labels favor nearby nodes and can appear through an obstructing surface. At most 2,000 nodal points are marked. Use orbit and Peel to inspect ambiguous locations. Pressures, remote moments, application points and couplings should also be checked against their numerical definitions and reaction balance.

## Navigate without floating panels

- Project editors replace the outline alongside the model. **Peel** and **Display** occupy the property area. Close one or press Escape to restore the previous controls. On small screens, the viewport and inspector stack.
- Material library, study guide, model check, command search and help use full workspace pages. **Back** returns to the parent. Nested material editors return to the library. The module strip remains available. Native select lists, tooltips and file choosers use browser controls.
- Open **Examples**, choose the workspace and model, then select **Open**. In Project, **Add to Project** appends the selected study. Browsing leaves the current study unchanged.
- Search with **Ctrl+K**, then use the arrow keys and Enter. Selecting an example prepares it in the library. **Add to Project** inserts it.
- In Project use **F** to fit, **I** for the default orientation, **M** for mesh lines, **Shift+F** to expand graphics and **Escape** to restore the layout. **Ctrl+Enter** runs the study, **Ctrl+Z** undoes an input change and **Ctrl+S** saves the project. On a Mac, **Cmd** works in place of Ctrl. Text fields retain their normal editing shortcuts. After an edit rebuilds the outline or inspector, keyboard focus stays on the same control, or moves to the adjacent one when Tab committed the edit.
- Drag the two dividers to adjust the outline and inspector. Focus a divider to resize it with the arrow keys. Double-click to reset. The orientation cube and View list set the camera without changing pan or zoom.
- Tab to a 3D viewport or click it. The arrow keys orbit, **Shift** with the arrow keys pans, and **+** and **−** zoom. On a touch screen, drag with one finger to orbit, drag with two fingers to pan and pinch to zoom. Dynamics accepts the same pan and zoom controls, and **Reset view** clears them.
- In a focused Static Structural, Project or Elements viewport, **Enter** probes the element at the center of the view. **P** opens a field for an element number, including interior elements, and **]** and **[** step through elements. Escape closes the field. A numbered probe in Project reports the mean nodal value of the chosen face.
- On screens up to 760 px wide, the run or solve command stays pinned at the right edge of the command strip. While a cancellable run is active, its cancel command takes that place.
- **Compare** in Static Structural solves the other mesh resolutions in a background worker and fills the table as each one finishes. Editing the case cancels the comparison.
- **Min/Max** marks finite samples from the current supported field and frame. Displayed node and element numbers start at 1. Model JSON uses zero-based node indices. Ties show the first sample. An element label points to the corner centroid. The peak can occur elsewhere. Higher-order interpolants can exceed nodal extrema. Peel disables this overlay. PNG export includes the markers but omits the interactive cube.

## Responsiveness and verification

The [paired Edge benchmark](../audit/ui-flow-0.15.json) compared six pairs of fresh browser contexts on the same Windows workstation, alternating 0.14 with 0.15. The median time from navigation to the first rotor result was 971 ms in 0.14 and 987 ms in 0.15. Reruns took 39 and 43 ms. Switching to Setup took 2.35 and 4.00 ms. Switching to Results took 2.25 and 3.80 ms. These measurements include synchronous layout. They exclude subsequent painting and GPU completion. The 0.15 interface has a small cost in this test.

See the [40 Edge UI suites](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.15-browser.txt) and [solver regression checks](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.15.txt). The Windows DLL and Wasm kernel are byte-identical to 0.14. See the [0.14 report](../reports/PERFORMANCE.md) for physics, mesh and simulation benchmarks.

See the [0.14 performance report](../reports/PERFORMANCE.md) for solver limits and measured comparisons.
