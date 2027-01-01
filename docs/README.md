# GFEM documentation

Start with the [workbench guide](GUIDE.md) or [open GFEM](https://gokayfem.github.io/GFEM/). To work offline, download [GFEM.html](https://github.com/gokayfem/GFEM/releases/latest/download/GFEM.html) (or the [GitHub Pages copy](https://gokayfem.github.io/GFEM/GFEM.html)) and open it in your browser. You can also [build GFEM from source](../README.md#build-and-test). Commands and JavaScript examples in these guides assume the repository root unless a different directory is specified.

[First study](#first-study) · [Prepare a model](#prepare-a-model) · [Choose a study](#choose-a-study) · [Results](#inspect-and-present-results) · [Automation](#automate-from-the-command-line) · [Development](#develop-gfem) · [Reports](#reports-and-audits)

## First study

Select **Examples** in the title bar to compare the [matte blue rotor](https://gokayfem.github.io/GFEM/#examples/film) with the [displacement field](https://gokayfem.github.io/GFEM/#examples/enamel). **Open live in Media** runs the rotor example separately from the active project.

1. In **Examples → Project**, choose **Bonded bracket · combined loads**, then **Add to Project** and **Run study**. The [bracket walkthrough](workbench/PROJECT.md#run-a-model-and-check-the-forces) shows how to check the applied forces and moments against the reactions.
2. Use **Capture load case** before editing. [Select a surface](workbench/WORKBENCH.md#make-a-region), change a pressure or restraint, and inspect the highlighted faces and [units](workbench/UNITS.md).
3. Run the updated study. Check the balance again, then [compare meshes](physics/CONVERGENCE.md) before interpreting a local stress maximum.

The [workspace tour](GUIDE.md#workspaces) covers every workspace, and the [worked examples](GUIDE.md#worked-examples) go further.

## Prepare a model

| Task | Guides |
| --- | --- |
| Find your way around | [Workspace controls](workbench/WORKSPACE.md) · [Project workflow](workbench/PROJECT.md) · [Regions and model checks](workbench/WORKBENCH.md) |
| Create geometry | [Geometry Generation](development/GEOMETRY.md) · [Volume mesh for FEA](development/GEOMETRY.md#volume-mesh-for-fea) |
| Bring in geometry | [STEP assemblies](workbench/CAD-IMPORT.md) · [Bored plates](workbench/STEP-BORE.md) · [Transform a case](workbench/TRANSFORM.md) |
| Build or replace a mesh | [Mesh tools](workbench/MESH-TOOLS.md) · [Surface remeshing](physics/SPATIAL.md#surface-meshing) · [Transfer assignments](workbench/PROJECT-REMESH.md) |
| Prepare a 3D print | [Print preparation, analysis and slicer exchange](workbench/PRINT.md) |
| Choose a material | [Material library](../materials/LIBRARY.md) · [Property sources and licenses](../materials/NOTICES.md) · [Material response](physics/MATERIAL-STUDY.md) |
| Set loads and units | [Units](workbench/UNITS.md) · [Pressure maps](workbench/PRESSURE-MAP.md) · [Unit symbols](workbench/QUANTITIES.md) · [SI case conversion](physics/MIXED-SI.md) |
| Get help in the workbench | [Assistant and optional OMP companion](development/ASSISTANT.md) |

## Choose a study

The [element guide](physics/ELEMENTS.md) describes supported shapes and formulations. Each study has its own restrictions. The [example cases](../examples/) contain editable inputs.

| Study | Guides |
| --- | --- |
| Structural response | [Static mechanics](physics/MECHANICS.md) · [Advanced cases](physics/ADVANCED.md) · [Iterative solvers](physics/PCG.md) · [Convergence](physics/CONVERGENCE.md) |
| Vibration and dynamics | [Modes](physics/SPARSE-MODES.md) · [Modal mass](physics/MODAL-MASS.md) · [Harmonic response](physics/HARMONIC.md) · [Transient Hex8](physics/STUDIES.md) |
| Contact and impact | [Rigid obstacles](physics/ADVANCED.md#rigid-obstacles) · [Impact](physics/IMPACT-STUDY.md) · [Multiple contact pairs](physics/IMPACT-MULTI.md) |
| Nonlinear response | [Cyclic plasticity](physics/CYCLIC-SOLID.md) · [Viscoelasticity](physics/VISCO.md) · [Solid loading paths](physics/SOLID-PATH.md) |
| Stability | [Stability studies](physics/STABILITY.md) · [Solid buckling](physics/SOLID-BUCKLING.md) · [Arc-length continuation](physics/ARC.md) |
| Heat and fluids | [Thermal studies](physics/THERMAL-STUDY.md) · [Acoustic coupling](physics/FSI-STUDY.md) · [Moving fluids and flexible solids](physics/MOVING-FLUID.md) · [Particle fluids](physics/SPATIAL.md#particle-fluids) |

## Inspect and present results

- Adjust contours, lighting and PNG output in the [field display](media/RENDERING.md), or choose a [particle display](media/PARTICLE-RENDER.md).
- Use [Media](media/MEDIA.md) for load playback, the topology optimization example and fluid visualization. Check [what each field represents](media/MEDIA-SOURCES.md) before interpreting a contour, animation or extrusion.
- Export [images and video](media/MEDIA.md#deliverables) or a [GLB model](media/MEDIA-GLB.md).

## Automate from the command line

- Run [saved projects and brick decks](GUIDE.md#command-line-solvers) or [batches](development/BATCH.md).
- [Stream field samples](development/STREAM.md) or export a [time series](development/SERIES.md).
- [Slice a print export locally](../tools/print/README.md).
- Connect an [external MCP client](development/ASSISTANT.md#external-mcp-clients).

## Develop GFEM

| Topic | Guides |
| --- | --- |
| Contribute | [Contributing](../CONTRIBUTING.md) · [Verify and rebuild](GUIDE.md#verify-and-rebuild) · [Build, tests and releases](development/BUILD.md) · [Third-party notices](../notices/README.md) · [Security policy](../SECURITY.md) · [Changelog](../CHANGELOG.md) |
| Kernels | [Blood kernel interface](development/ABI.md) · [Native adapter for mixed elements](development/NATIVE-ELEMENTS.md) |
| Rendering and export | [Field shader](media/RENDERING.md#how-the-shader-works) · [Simulation pacing and visual quality](media/MEDIA-PERFORMANCE.md) · [Media export API](media/MEDIA-EXPORT.md) · [Lighting asset and sampling](media/MEDIA-ENV.md) |
| Design | [Interface references](workbench/UI-references.md) · [Assistant research and plan](development/WORKBENCH-AGENT.md) |

## Reports and audits

These describe earlier builds and test environments. Check the [current workflow](../.github/workflows/verify.yml) for what runs on each change.

- **Reference comparisons** · [0.7 contact and modal checks](reports/CHECKS-0.7.md) · [CalculiX comparisons](reports/DYNAMIC-CHECK.md) · [Moving-fluid sensitivity](reports/MOVING-CHECK.md)
- **Performance** · [0.18 measurements](reports/PERFORMANCE-0.18.md) · [0.17 trial](reports/PERFORMANCE-TRIAL.md) · [0.14 comparison](reports/PERFORMANCE.md)
- **Release reviews** · [0.12 release](reports/RELEASE-0.12.md) · [0.10 assessment](reports/OVERHAUL.md) · [0.7 workstreams](reports/WORKSTREAMS.md)
- **0.10 audits** · [Geometry](audit/GEOMETRY.md) · [Loads](audit/LOADS.md) · [Mechanics](audit/MECHANICS.md) · [Other physics](audit/PHYSICS.md)
- **Data** · [Reports and logs](reports/) · [Audit data](audit/)
