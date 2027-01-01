# GFEM documentation

Start with the [workbench guide](GUIDE.md) or [build GFEM from source](../README.md). To use the offline workbench, open a local copy of [GFEM.html](../dist/GFEM.html) in your browser. Commands and JavaScript examples in these guides assume the repository root unless a different directory is specified.

## First study

Select **Examples** in the title bar to compare the [matte blue rotor](https://gokayfem.github.io/GFEM/#examples/film) with the [displacement field](https://gokayfem.github.io/GFEM/#examples/enamel). **Open live in Media** runs the rotor example separately from the active project.

1. In **Examples → Project**, choose **Bonded bracket · combined loads**, then **Add to Project** and **Run study**. The [bracket walkthrough](workbench/PROJECT.md#run-a-model-and-check-the-forces) shows how to check the applied forces and moments against the reactions.
2. Use **Capture load case** before editing. [Select a surface](workbench/WORKBENCH.md#make-a-region), change a pressure or restraint, and inspect the highlighted faces and [units](workbench/UNITS.md).
3. Run the updated study. Check the balance again, then [compare meshes](physics/CONVERGENCE.md) before interpreting a local stress maximum.

## Prepare a model

| Task | Guides |
| --- | --- |
| Bring in geometry | [STEP assemblies](workbench/CAD-IMPORT.md) · [Bored plates](workbench/STEP-BORE.md) · [Transform a case](workbench/TRANSFORM.md) |
| Build or replace a mesh | [Mesh tools](workbench/MESH-TOOLS.md) · [Surface remeshing](physics/SPATIAL.md) · [Transfer assignments](workbench/PROJECT-REMESH.md) |
| Prepare a 3D print | [Print preparation, analysis and slicer exchange](workbench/PRINT.md) |
| Choose a material | [Material library](../materials/LIBRARY.md) · [Property sources and licenses](../materials/NOTICES.md) · [Material response](physics/MATERIAL-STUDY.md) |
| Set loads and units | [Workspace controls](workbench/WORKSPACE.md) · [Pressure maps](workbench/PRESSURE-MAP.md) · [Unit symbols](workbench/QUANTITIES.md) · [SI case conversion](physics/MIXED-SI.md) |

## Choose a study

The [element guide](physics/ELEMENTS.md) describes supported shapes and formulations. Each study has its own restrictions. The [example cases](../examples/) contain editable inputs.

| Study | Guides |
| --- | --- |
| Structural response | [Static mechanics](physics/MECHANICS.md) · [Advanced cases](physics/ADVANCED.md) · [Iterative solvers](physics/PCG.md) |
| Vibration and dynamics | [Modes](physics/SPARSE-MODES.md) · [Modal mass](physics/MODAL-MASS.md) · [Harmonic response](physics/HARMONIC.md) · [Transient Hex8](physics/STUDIES.md) |
| Contact and impact | [Impact](physics/IMPACT-STUDY.md) · [Multiple contact pairs](physics/IMPACT-MULTI.md) |
| Nonlinear response | [Cyclic plasticity](physics/CYCLIC-SOLID.md) · [Viscoelasticity](physics/VISCO.md) · [Solid loading paths](physics/SOLID-PATH.md) |
| Stability | [Stability studies](physics/STABILITY.md) · [Solid buckling](physics/SOLID-BUCKLING.md) · [Arc-length continuation](physics/ARC.md) |
| Heat and fluids | [Thermal studies](physics/THERMAL-STUDY.md) · [Acoustic coupling](physics/FSI-STUDY.md) · [Moving fluids and flexible solids](physics/MOVING-FLUID.md) · [Particle fluids](physics/SPATIAL.md) |

## Inspect and present results

Use [Media](media/MEDIA.md) for load playback, the topology optimization example and fluid visualization. Check [what each field represents](media/MEDIA-SOURCES.md) before interpreting a contour, animation or extrusion.

- [Lighting and textures](media/MEDIA-ENV.md) · [Particle display](media/PARTICLE-RENDER.md) · [Preview performance](media/MEDIA-PERFORMANCE.md)
- [Image and video export](media/MEDIA-EXPORT.md) · [GLB export](media/MEDIA-GLB.md)

## Automate and verify

- Use the [persistent Assistant, optional OMP companion and local MCP tools](development/ASSISTANT.md).
- Run [batches](development/BATCH.md), [stream field samples](development/STREAM.md) or export a [time series](development/SERIES.md).
- Build the [Windows native adapter](development/NATIVE-ELEMENTS.md) or inspect the [Blood kernel interface](development/ABI.md).
- Review the [0.18 measurements](reports/PERFORMANCE-0.18.md), [CalculiX comparisons](reports/DYNAMIC-CHECK.md), [load checks](audit/LOADS.md) and [physics limitations](audit/PHYSICS.md).

Versioned [reports and logs](reports/) describe earlier builds and test environments. Check the [current workflow](../.github/workflows/verify.yml) for what runs on each change.
