# Ansys material names and public examples

[ansys.json](ansys.json) indexes 190 distinct names. Each record links to the specific guide page or XML file that supports it. Only 10 records include numerical inputs. The other 180 provide search terms for locating the relevant material definition. A name alone cannot establish a grade, heat treatment, loading regime or constitutive law.

## Coverage in Ansys 2026 R1

The [Engineering Data library overview](https://ansyshelp.ansys.com/public/Views/Secured/corp/v261/en/wb_eda/eda_ansys_matlib.html) describes the libraries and analysis-specific filtering. The guide pages below establish individual names.

| Source | Distinct names | Scope |
| --- | ---: | --- |
| [Explicit Dynamics §11.2](https://ansyshelp.ansys.com/public/Views/Secured/corp/v261/en/exd_ag/ds_material_library.html) | 149 | All six categories. The 150 entries include CU OFHC twice. Ansys cautions that some definitions are partial. |
| [Powder Bed Fusion §5.2](https://ansyshelp.ansys.com/public/Views/Secured/corp/v261/en/add_ag/def_eng_data_wowiz.html) | 8 | All listed additive samples. The guide prints the titanium entry as Ti-6AI-4V with a capital I. |
| [ACP kiteboard tutorial §7.2.2](https://ansyshelp.ansys.com/public/Views/Secured/corp/v261/en/acp_tut/acp_tut7_setup.html) | 3 | Composite samples visible in the Engineering Data selection figure. |
| [Mechanical bracket tutorial §10.1](https://ansyshelp.ansys.com/public/Views/Secured/corp/v261/en/mech_tut/ds_fe_tutorial.html) | 1 | Aluminum Alloy from General Materials. Structural Steel is separately indexed using the XML example below. |
| [Mechanical material view §7.2.3](https://ansyshelp.ansys.com/public/Views/Secured/corp/v261/en/wb_sim/ds_eda_mat_data_pane.html) | 1 | A single wrought aluminum example explicitly attributed to GRANTA Materials Data for Simulation. |
| Public PyAnsys XML examples | 28 | Additional names from the two repositories below, including local project labels. |

Names retain source spellings and punctuation, including apparent typographical errors. Whitespace is collapsed and equal names are indexed once without regard to case. Separate spellings such as SS 304 and SS-304 remain searchable. A shared name does not imply that two definitions have equal properties. The index omits purely numeric identifiers and anonymous unit-test placeholders.

No installed engineering database or proprietary GRANTA records are distributed. Coverage of General, Composite and GRANTA is partial. The index does not attempt to inventory General Nonlinear, Hyperelastic, Magnetic B-H, Thermal, Fluid or GeoMechanical libraries. The [Mechanical search guide](https://ansyshelp.ansys.com/public/Views/Secured/corp/v261/en/wb_sim/ds_eda_search_field.html) describes how to filter the available libraries in an installation.

## Public Engineering Data XML

The [Ansys example-data repository](https://github.com/ansys/example-data/blob/f23145746df5a2711d5144bdcecf2bdca01bcdf4/LICENSE) and [Ansys Materials Manager repository](https://github.com/ansys/pymaterials-manager/blob/efccfc589becae0546af7966e3893df8694e2cf5/LICENSE) publish MIT licenses. The index uses snapshots identified by Git commit in each source URL. These examples span different project versions and may include arbitrary model names. The [Materials Manager fixture](https://github.com/ansys/pymaterials-manager/blob/efccfc589becae0546af7966e3893df8694e2cf5/tests/data/steel_eglass_air.xml) supplies Epoxy E-Glass UD. Its directional moduli are outside the isotropic subset.

For each numerical entry, the density and isotropic elasticity refer to the same material in the same XML file at the same tabulated temperature. Young's modulus E in MPa equals Pa divided by 10⁶. Poisson's ratio nu is dimensionless. Density rho in tonne/mm³ equals kg/m³ divided by 10¹². Each note identifies the sample condition. The reduced values omit all nonlinear, damage, temperature evolution and rate behavior. Validate units, material identity and suitability before use.

* [Structural Steel](https://github.com/ansys/example-data/blob/f23145746df5a2711d5144bdcecf2bdca01bcdf4/result_files/engineeringData/MatML.xml), [Copper Alloy](https://github.com/ansys/example-data/blob/f23145746df5a2711d5144bdcecf2bdca01bcdf4/pymechanical/00_basic/example_09_mat_copper_alloy.xml) and [Corecell_A550](https://github.com/ansys/example-data/blob/f23145746df5a2711d5144bdcecf2bdca01bcdf4/pydpf-composites/random_vibration/MatML.xml) use each file's single point near 0 °C. This may be a default reference coordinate.
* [Rotor blade MAT1](https://github.com/ansys/example-data/blob/f23145746df5a2711d5144bdcecf2bdca01bcdf4/pymechanical/embedding/example_10_td_055_Rotor_Blade_Mat_File.xml) uses the 22 °C row.
* [Exhaust manifold](https://github.com/ansys/example-data/blob/f23145746df5a2711d5144bdcecf2bdca01bcdf4/pyansys-workflow/exhaust-manifold/pymechanical/Nonlinear_Material.xml) materials 2, 3, 4, 5, 7 and 8 use the 298.15 K row. Material 1 has different temperature coordinates for density and elasticity. Material 6 reports an unusually low density for steel in kg/m³. Both remain name-only.
* The [Taylor bar](https://github.com/ansys/example-data/blob/f23145746df5a2711d5144bdcecf2bdca01bcdf4/pymechanical/00_basic/example_08_Taylor_Bar_Mat.xml) lacks explicit unit factors for the numerical conversion. The [steel contact example](https://github.com/ansys/example-data/blob/f23145746df5a2711d5144bdcecf2bdca01bcdf4/pymechanical/00_basic/example_06_Mat_Steel.xml) lacks density. Neither borrows values from a similarly named record.

## Repository notices

### example-data

```text
MIT License

Copyright (c) 2020 - 2026 Synopsys, Inc. and ANSYS, Inc. All rights reserved.

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### pymaterials-manager

```text
MIT License

Copyright (c) 2022 - 2026 Synopsys, Inc. and ANSYS, Inc. All rights reserved.

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
