# GFEM Mechanical interface review

Keep the model tree, selected properties and results visible together. Place camera controls near the viewport. Keep the active region, units, selection prompts and solve messages visible while editing.

## ParaView

Kitware published [6.2.1 release notes](https://www.kitware.com/paraview-6-2-1-release-notes/). The [6.2.0 release notes](https://www.kitware.com/paraview-6-2-0-release-notes/) show a [Python Calculator properties panel](https://www.kitware.com/main/wp-content/uploads/2026/09/improved-python-calculator-1024x705.png) with aligned property names, editable values and an explicit data association.

The [6.2.0 guide](https://docs.paraview.org/en/v6.2.0/UsersGuide/introduction.html) also reuses a [full-window screenshot](https://docs.paraview.org/en/v6.2.0/_images/GUIOverview.png) whose title bar reads **5.12.0-RC3**. It shows the pipeline above Properties, a large neighboring render view and a narrow lower status bar. Treat that image as evidence for workspace organization only.

**Design lesson.** Use aligned property rows and attach field units and sampling location to the displayed result. Keep camera and display controls near the viewport.

## Questions to use when reviewing GFEM

- Can an engineer choose the same surface from the viewport or the region list and confirm the selection visually?
- Can they tell whether they specified a total force, a traction or pressure, and check the resulting force and moment?
- Can they identify which components of motion are restrained and where the reaction acts?
- Does each plotted value identify its units, averaging method and location? Can they check it against the underlying samples and a finer mesh?
