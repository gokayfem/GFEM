# Published alloy properties

[alloys.json](alloys.json) contains 49 material records from five open-access journal articles. Each record takes all its values from one published row or one material column. The collection distinguishes **45 ultrasonic estimates** from **four sets of numerical model inputs**. A repeated grade may refer to different specimens, processes or modeling conditions. Select by the source and condition as well as by name.

## Fields and units

| Field | Quantity | Stored unit | Conversion from the articles |
| --- | --- | --- | --- |
| E | Young's modulus | MPa | Multiply GPa by 1,000 |
| nu | Poisson's ratio | dimensionless | As printed |
| rho | Mass density | tonne/mm³ | Multiply Mg/m³ by 10⁻⁹ or kg/m³ by 10⁻¹² |
| alpha | Linear thermal expansion coefficient | ppm/K | Multiply K⁻¹ by 10⁶ |
| k | Thermal conductivity | W/(m·K) | A temperature interval of 1 °C equals 1 K |
| cp | Specific heat capacity | J/(kg·K) | Same interval convention |

All records supply E, nu and rho. The four simulation records also supply k and cp. Only the Ti-6Al-4V and Inconel 718 simulation tables include alpha. Missing fields indicate unavailable data in that table. They should never be read as zero. The thermal fields use the units above even when the mechanical model uses millimetres and tonnes.

## Sources and scope

* **19 ferrous and 26 nonferrous specimens.** K. Ono (2020), [Dynamic Viscosity and Transverse Ultrasonic Attenuation of Engineering Materials](https://www.mdpi.com/2076-3417/10/15/5265), Appendix A, Tables A1 and A2. The author inferred isotropic elastic constants from sound velocities. The HV suffix identifies the reported Vickers hardness and helps distinguish specimens of the same nominal alloy. It does not identify temper or heat treatment. The selection omits rows marked with a separate T or S orientation and excludes single crystals. The tables do not assign a test temperature to each specimen. Check whether dynamic stiffness is appropriate for a static design calculation.
* **Ti-6Al-4V.** Lu et al. (2021), [Warpage Analysis and Control of Thin-Walled Structures Manufactured by Laser Powder Bed Fusion](https://www.mdpi.com/2075-4701/11/5/686), Table 4. The record uses only the 20 °C row. The article provides other temperatures for process simulation.
* **Inconel 718.** Ahmed, Barsoum and Abu Al-Rub (2022), [Numerical Investigation on the Effect of Residual Stresses on the Effective Mechanical Properties of 3D-Printed TPMS Lattices](https://www.mdpi.com/2075-4701/12/8/1344), Table 1. The solid phase has a room-temperature modulus of 165 GPa in this model. The effective stiffness of a porous lattice depends on its geometry. Ono's separate ultrasonic specimen gives 199.5 GPa.
* **316L stainless steel.** Teimouri (2023), [Multiscale Modeling of a Chain Comprising Selective Laser Melting and Post-Machining toward Nanoscale Surface Finish](https://www.mdpi.com/1996-1944/16/24/7535), Table 1. The paper supplies one parameter set without a table temperature.
* **AISI 1045.** Ben Said and Wali (2022), [Accuracy of Variational Formulation to Model the Thermomechanical Problem and to Predict Failure in Metallic Materials](https://www.mdpi.com/2227-7390/10/19/3555), Table 8. The plane-strain cutting simulation starts at 20 °C. The workpiece table supplies one set of constants.

These articles are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The selection, unit conversions, searchable names and notes were prepared for this index. The records omit plasticity, failure, texture, manufacturing history and temperature evolution. Verify the actual grade, condition, loading rate and service temperature before using values in engineering decisions.
