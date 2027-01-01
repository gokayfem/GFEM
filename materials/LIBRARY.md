# GFEM material library

Open **Material library** in the title bar. Search by grade, formula, standard number or keyword. Filter by collection, property set or material group. Select a row to inspect the values, units, conditions and source. Check **Apply to** for the current solver and region. **Apply material** copies only the properties listed in the assignment hint. A disabled button gives the reason. In Elements, select **Solve** after assignment.

For example, search for **6061-T6**. Compare the FreeCAD card with the Abaqus panel benchmark. Their elastic moduli and densities differ. Choose the record that represents your problem. A name shared between collections does not imply the values match. The names, phases, temperatures and specimen variants remain separate. **Find other records** runs a text search without transferring any values.

## Provisional records

A record with a specific doubt about its values or its source carries `"status": "provisional"` and a `caution` explaining the doubt. Examples are an implausible specific heat or density, conflicting or inconsistent published constants, surrogate inputs meant only for one study, and values taken from an unverified excerpt. General advice, such as checking the grade or watching for volumetric locking, stays in the note. A record whose doubtful values were removed is not marked.

The list labels these rows **provisional**, and searching for "provisional" finds them. The detail pane shows the caution. **Apply material** then opens a confirmation step. Choose **Apply provisional material** to continue, or **Go back** or Esc to cancel. Changing the record or target also cancels. The absence of a mark does not certify a record.

## Attribution

Every built-in record has `author` and `license` fields, shown below the source link. Where no license is recorded, `license` holds a provenance statement. **Data notices** includes the [reuse basis for each source group](NOTICES.md) and the [article attributions](ATTRIBUTIONS.md).

## Coverage

| Collection | Elastic | Thermoelastic | Orthotropic | Liquid | Reference | Behavior |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| FreeCAD | 96 | 24 | – | – | 17 | – |
| Engineering grades | 16 | 4 | – | – | – | – |
| Articles · alloys | 47 | 2 | – | – | – | – |
| Articles · nonmetals | 38 | 6 | – | – | – | – |
| Articles · polymers & electronics | 35 | 16 | – | – | – | – |
| Articles · directional | – | – | 32 | – | – | – |
| EN design values | 20 | – | – | – | – | – |
| COMSOL examples | 31 | 7 | – | – | – | – |
| Ansys | 10 | – | – | – | 180 | – |
| Abaqus | 14 | – | – | – | 6 | – |
| Abaqus · articles | 10 | 13 | 5 | – | – | – |
| COMSOL index | – | – | – | – | 477 | – |
| CoolProp | – | – | – | 207 | 108 | – |
| DFT · de Jong | 1181 | – | – | – | – | – |
| Behavior index | – | – | – | – | – | 102 |
| Total | 1498 | 72 | 37 | 207 | 788 | 102 |

Rows count source records. Searchable names can repeat across sources. Behavior entries are index terms. “Reference” covers both names with no numerical properties and datasets without a complete supported set. A button is enabled only when the properties suit the selected solver. **Thermoelastic** rows have all six inputs for Thermal. **Elastic** rows can also include some thermal properties. The strength fields, acoustic speed and gas properties are for reference.

- [COMSOL](COMSOL.md), [COMSOL model examples](EXAMPLES.md), [Ansys](ANSYS.md), [Abaqus](ABAQUS.md), [Abaqus simulations](FEA.md)
- [Alloys](ALLOYS.md), [engineering grades](GRADES.md), [nonmetals](NONMETALS.md), [polymers and electronics](SPECIALTY.md), [directional materials](DIRECTIONAL.md)
- [FreeCAD, CoolProp, calculated properties and licenses](NOTICES.md)
- [All records in CSV](inventory.csv)

The public examples and papers cover only part of the commercial libraries. The optional [COMSOL Material Library](https://www.comsol.com/material-library) includes variable-dependent property functions. [Ansys Engineering Data](https://ansyshelp.ansys.com/public/Views/Secured/corp/v261/en/wb_eda/eda_ansys_matlib.html) includes libraries that depend on the analysis and configuration. [Abaqus/CAE](https://docs.software.vt.edu/abaqusv2026/English/SIMACAECAERefMap/simacae-c-prplibraryoverview.htm) lets users assemble their own libraries. The [SPlisHSPlasH](https://github.com/InteractiveComputerGraphics/SPlisHSPlasH) particle methods and [Instant Meshes](https://github.com/wjakob/instant-meshes) surface mesher have no comparable engineering material database.

## Solver scope

| Target | Properties copied | Limits |
| --- | --- | --- |
| Static Structural | E, ν, density, linear expansion | Isotropic part or selected half. Missing expansion is zero for a mechanical case and blocks temperature loading until supplied. Undo restores the previous values. |
| Elements | E, ν and density, or nine directional constants and density | Select the existing material in Properties. Geometry, section and free strain remain. Directional assignment on supported standard 3D solids aligns axes 1, 2, 3 with X, Y, Z. Edit the rotation in JSON when the specimen is oriented differently. |
| Materials | Elastic stiffness | The rotated stiffness plot shows constrained C₁₁. Isotropic materials give a flat line. |
| Thermal | E, ν, density, linear expansion, conductivity and specific heat | Constant isotropic properties in the heated bar. |
| Particle Fluids | Liquid rest density and kinematic viscosity | Restarts the current scene. Numerical sound speed stays unchanged. No phase change or thermal evolution. |

Static and Elements JSON cases and particle restarts retain source metadata in `catalog`, including `author`, `license` and, for provisional records, `status` and `caution`. These four fields are optional, so cases saved before they existed still load. Geometry or numerical changes can make a case unsuitable even when a record passes validation. Check orientation, manufacturing route, loading rate, environment and validity range. The material library does not supply automatic nonlinear calibration, failure criteria, allowable stresses or certification.

## Personal material data

Under **Personal library & data notices**, enter a new elastic card or import a local file. The form accepts E in MPa and density in kg/m³. A new card copies the selected name only. Enter the source and conditions yourself. Use **Export personal library** for a portable JSON backup. Browser storage can be unavailable, cleared or separate for each HTML path. The importer is local and does not send files to vendors. The limit is 10 MiB per import and 2,500 personal records. A failed import leaves existing records unchanged.

- **CSV** accepts isotropic material data. Download **CSV template** for the exact headers and units. Name, source, E, ν and density are required. Alpha, k, cp and note are optional. The inventory CSV has extra columns and is a report. For import, use the template.
- **Abaqus INP** accepts a constant subset of *MATERIAL, *ELASTIC and *DENSITY with optional expansion, conductivity and specific heat. Select the correct consistent unit system before import. A deck does not declare its units. Use m–kg–s or mm–tonne–s, both with force in N and temperature differences in K. In mm–tonne–s, specific heat in mJ/(tonne·K) is divided by 10⁶ to obtain J/(kg·K). Complex laws and dependencies are rejected.
- **Ansys XML** extracts only constant isotropic E, ν and density from compatible Engineering Data MatML records with supported explicit units. No strengths, thermal properties or plastic curves are assigned. An incompatible file is rejected.
- **GFEM JSON** accepts an array of property records. Density is in tonne/mm³. Orthotropic cards use an ortho array in the order E₁, E₂, E₃, ν₁₂, ν₂₃, ν₁₃, G₁₂, G₂₃, G₁₃ and a density. Moduli are in MPa. Liquid cards require phase="liquid", rho and visc in m²/s. Optional `author` and `license` text is kept. A card with `"status": "provisional"` also needs a `caution`.
- For other sources including COMSOL, evaluate the properties at the required state and transfer them to the form or CSV. Direct MPH parsing and evaluation of commercial material functions are unsupported.

## Data and reproduction

The browser bundles local JSON. Only following a source link needs a network connection. Native Blood and WebAssembly kernels use the case's numerical values. Cards typically store density in tonne/mm³ and E in MPa. The library displays density in kg/m³. Conversion to SI density multiplies by 10¹². The Static Structural editor also converts E to GPa.

**FreeCAD cards** without a Poisson ratio get one derived from Young's and shear moduli, ν = E/(2G) − 1. For metals the generator withholds a derived ratio outside 0.25–0.40 and records the rejected value in the note. Ratios stated directly on a card are unaffected. Credit sentences in a card's description are copied into the note.

**Calculated crystal aggregates** use the [de Jong et al. dataset](https://doi.org/10.5061/dryad.h505v) through [matminer](https://ndownloader.figshare.com/files/13220603). Each record keeps its Materials Project ID and space group. These zero-temperature estimates assume an isotropic aggregate. With Hill bulk and shear moduli K and G in GPa, E in MPa is 9000KG/(3K+G) and ν is (3K−2G)/(6K+2G). Density comes from site occupancy, atomic mass and cell volume. These are model estimates. They do not capture porosity, texture or a commercial grade.

**Fluid states** use CoolProp at 101325 Pa. Kinematic viscosity equals dynamic viscosity divided by SI density. Selected concentrations of aqueous solutions are mass fractions. Each state is a separate constant-property record. The solver does not interpolate across them.

**EN design values** use the public summaries linked in each record. Concrete stiffness is the approximate secant modulus for quartzite aggregate. The reinforcement contribution to stiffness is excluded. Steel uses common elastic properties.

To rebuild the open generated subsets, run the following from the source root. Python regeneration uses PyYAML, CoolProp 8.2.0, NumPy and periodictable 2.1.0. The crystal archive checksum is pinned in the generator. Neither Python nor a data download is needed to rebuild the application from the included JSON.

```
python materials/generate.py cards
python materials/generate.py fluids
python materials/generate.py crystals elastic_tensor_2015.json.gz
node tools/cli/inventory.js materials/inventory.csv
node scripts/build-web.js
node tests/unit/test-catalog.js
node scripts/verify.js --wasm-only
```

Edge and Playwright are required for tests/browser/ui-catalog.cjs, tests/browser/ui-personal.cjs and tests/browser/ui-ansys-reader.cjs. Kernel checks test admissibility and numerical consistency. They cannot establish the physical accuracy of a source or its suitability for a particular part.
