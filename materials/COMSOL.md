# COMSOL 6.4 material name index

[comsol.json](comsol.json) identifies 477 material selections, grades and named products from 64 public COMSOL documentation pages. It covers Built-in, all 18 [module-specific library headings](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.70.html) and five examples from the separate Material Library product. Coverage within libraries is partial.

Each record supplies a searchable name, its library group and a direct source. Follow the link to check the context. No numerical property sets, interpolation functions or licensed database files are included. A name alone cannot establish an elastic modulus, Poisson ratio and density for a particular state. Verify the material, condition, units and suitable constitutive law before use.

## Coverage by library

The link in each row opens one source. For libraries assembled from more than one example, use each record’s source for its own selection.

| Library | Records | Public evidence |
|---|---:|---|
| AC/DC | 12 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.71.html) |
| Battery | 23 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.72.html) |
| Bioheat | 13 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.73.html) |
| Building | 12 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.74.html) |
| Built-in | 26 | [Model selection](https://doc.comsol.com/6.4/doc/com.comsol.help.models.sme.motherboard_shock_response/motherboard_shock_response.html) |
| Composites | 6 | [Model selection](https://doc.comsol.com/6.4/doc/com.comsol.help.models.aco.composite_dome_tweeter_eigen/composite_dome_tweeter_eigen.html) |
| Corrosion | 13 | [Model selection](https://doc.comsol.com/6.4/doc/com.comsol.help.models.corr.atmospheric_corrosion/atmospheric_corrosion.html) |
| Electric Discharge | 19 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.77.html) |
| Equilibrium Discharge | 7 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.78.html) |
| Fuel Cell and Electrolyzer | 3 | [Model selection](https://doc.comsol.com/6.4/doc/com.comsol.help.models.fce.zero_gap_aec/zero_gap_aec.html) |
| Liquids and Gases | 25 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.80.html) |
| MEMS | 34 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.81.html) |
| Material Library | 5 | [Model selection](https://doc.comsol.com/6.4/doc/com.comsol.help.models.mems.thermal_expansion/thermal_expansion.html) |
| Nonlinear Magnetic | 164 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.82.html) |
| Optical | 11 | [Model selection](https://doc.comsol.com/6.4/doc/com.comsol.help.models.woptics.spp_otto_kretschmann/spp_otto_kretschmann.html) |
| Piezoelectric | 43 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.83.html) |
| Piezoresistivity | 4 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.84.html) |
| RF | 40 | [RF Module product listing](https://doc.comsol.com/6.4/doc/com.comsol.help.rf/rf_ug_modeling.05.52.html) |
| Semiconductor | 15 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.87.html) |
| Thermoelectric | 2 | [Reference manual](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.88.html) |

## Interpretation and omissions

- The [library overview](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.03.html) distinguishes Built-in examples, module libraries and the optional product. Built-in entries here come from explicit material-tree selections. Appearance presets, blank materials and user labels were excluded.
- Counts distinguish libraries and variants. Copper, for example, appears in more than one context. Magnetic grades and piezoelectric variants listed together were separated where identifiable. Chemical subscripts are inline. Some spellings follow the manual. The NCA electrode label omits an ambiguous formula. These search labels may differ from installed tree labels.
- RF includes named supplier products, some covering multiple grades. Unnamed series were excluded. The [Optical overview](https://doc.comsol.com/6.4/doc/com.comsol.help.comsol/comsol_ref_materials.25.85.html) describes over 1,700 materials. Only directly observed example selections appear here. Composites, corrosion and fuel-cell records are also examples.
- The [Material Library product page](https://www.comsol.com/material-library) lists 20,706 materials in the current product. Library sizes vary by release. The [6.4 browser guide](https://doc.comsol.com/6.4/doc/com.comsol.help.matlib/matlib_ug_using.3.02.html) describes folders and how to inspect phases, variations and references. Folder headings and advertised totals were never expanded into inferred grades. Consult the installed browser for exact availability and property provenance.

