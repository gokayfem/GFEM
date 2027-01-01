# Abaqus materials and behavior models

The [Abaqus Materials Guide](https://docs.software.vt.edu/abaqusv2026/English/SIMACAEMATRefMap/simamat-c-library.htm) describes behaviors that analysts combine in a material definition. [Abaqus/CAE libraries](https://docs.software.vt.edu/abaqusv2026/English/SIMACAECAERefMap/simacae-c-prplibraryoverview.htm) are collections of saved definitions that users can organize and share. The two indexes here cover selected public documentation from the 2025 and 2026 releases. They exclude proprietary libraries, customer data and licensed input decks. They make no claim to inventory a particular installation. The links use a copy of the documentation hosted by Virginia Tech. See [the mirror note](NOTICES.md).

## Materials

[abaqus.json](abaqus.json) contains 20 records. Each identifies a material or an example-specific variant and links to its source. A repeated substance can have different assumptions in different tests. Fourteen records include an elastic property set and a note. Six provide names and references only.

| Source and case | Scope of the numerical entry |
| --- | --- |
| [6061-T6 panel](https://docs.software.vt.edu/abaqusv2025/English/SIMACAEBMKRefMap/simabmk-c-exploadcylpanel.htm) | Shell alloy in the stated temper. The record omits the plastic response. |
| [Astroloy welding](https://docs.software.vt.edu/abaqusv2025/English/SIMACAEEXARefMap/simaexa-c-inertiaweld.htm) | Pipe model with constant elastic properties. The example also uses temperature and strain-rate effects. |
| [IN625 powder bed fusion](https://docs.software.vt.edu/abaqusv2025/English/SIMACAEEXARefMap/simaexa-c-amlaserpowderbedfusion.htm) | Table 1 at 21 °C and the specified bulk density for the build and plate. This single point cannot represent a thermal cycle or loose powder. |
| [Copper rod impact](https://docs.software.vt.edu/abaqusv2026/English/SIMACAEBMKRefMap/simabmk-c-rodimpact.htm) | Elastic inputs for the rod. The example does not establish a commercial grade or temper. |
| [Discrete element verification](https://docs.software.vt.edu/abaqusv2025/English/SIMACAEVERRefMap/simaver-c-demanalysis.htm) | Ten distinct sphere input sets from Table 2. The test number identifies the assumed condition. Tests 6 and 7 share one set. The small aluminum sphere in test 5 repeats test 4. Nylon uses only the small sphere density. The artificially heavy spheres are excluded. Both polyethylene sets list 1,400 kg/m³, well above unfilled polyethylene, and are marked provisional. |

The numerical fields use the mm–N–s system. Young’s modulus E is in MPa, Poisson’s ratio nu is dimensionless, and mass density rho is in tonne/mm³. Multiply GPa by 1000 and kg/m³ by 10⁻¹². One Mg equals one tonne. Each property triple comes from one documented case. For example, copper in the rod has E = 110000 MPa, while the DEM test 4 sphere has E = 120000 MPa. Neither value establishes an allowable for a supplied part. Check grade, process, temperature and loading against the actual material before use.

The reference-only entries cover [EN AW-7108 T6](https://docs.software.vt.edu/abaqusv2026/English/SIMACAEEXARefMap/simaexa-c-failurealuminumextrusion.htm), [Types 304 and 316](https://docs.software.vt.edu/abaqusv2025/English/SIMACAECAERefMap/simacae-t-prpmechanicalplasticplasticornl.htm), [aluminum-killed steel](https://docs.software.vt.edu/abaqusv2025/English/SIMACAEEXARefMap/simaexa-c-deepdrawcup.htm), [T300/976](https://docs.software.vt.edu/abaqusv2026/English/SIMACAEEXARefMap/simaexa-c-damagefailcomplate.htm) and [unidirectional graphite-epoxy](https://docs.software.vt.edu/abaqusv2026/English/SIMACAEEXARefMap/simaexa-c-laminpanel.htm). The cited passages do not establish a complete applicable isotropic triple. In particular, a single axial modulus cannot describe an orthotropic ply.

## Behavior models

[laws.json](laws.json) contains 102 searchable entries grouped by behavior. The count includes individual potentials, hardening rules and failure criteria. It does not measure independent solvers or supported GFEM features. Each entry links to a documentation section and carries no material coefficients.

Examples include [isotropic hyperelastic potentials](https://docs.software.vt.edu/abaqusv2026/English/SIMACAEMATRefMap/simamat-c-hyperelastic.htm), [cyclic metal hardening](https://docs.software.vt.edu/abaqusv2026/English/SIMACAEMATRefMap/simamat-c-hardening.htm), [damage initiation in composites](https://docs.software.vt.edu/abaqusv2026/English/SIMACAEMATRefMap/simamat-c-damageinitfibercomposite.htm) and [cohesive interfaces](https://docs.software.vt.edu/abaqusv2026/English/SIMACAEELMRefMap/simaelm-c-cohesivebehavior.htm). A criterion may require a separate evolution law, and a model may require calibration and specific elements. Coverage focuses on mechanical response with selected viscosity and equation-of-state models. Thermal, electromagnetic, diffusion, user-defined and specialist options are outside this index.
