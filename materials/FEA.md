# Abaqus study inputs

[fea.json](fea.json) adds 28 elastic material cases from nine open-access papers that used Abaqus. Each record identifies the source and the conditions under which its constants were used. This supplement is separate from the [Abaqus documentation index](ABAQUS.md). The count includes distinct temperatures and repeated materials under different model assumptions.

- **10 isotropic elastic cases** cover bridge, building, rail and welding models. The ABS entry also includes conductivity.
- **13 thermoelastic cases** give individual temperatures for a carbon steel plate and a casting roll. Hold each set fixed. The source studies change properties with temperature and include inelastic behavior. GFEM does not reconstruct those histories.
- **5 orthotropic cases** cover a turbine blade skin, a pine stiffener and carbon–carbon plates at three temperatures. Check the source axes before using these constants in a different geometry.

Where a card has no temperature, the cited constants have no explicit temperature assigned here. No default room-temperature condition is implied. Component names identify equivalent inputs where the publication gives no grade.

## Conversions and limits

Moduli are in MPa, with GPa multiplied by 1,000. Density is in tonnes/mm³, using kg/m³ × 10⁻¹² or g/cm³ × 10⁻⁹. Poisson ratios are dimensionless. The directional array stores E₁, E₂, E₃, ν₁₂, ν₂₃, ν₁₃, G₁₂, G₂₃, G₁₃ in that order. The blade paper prints the 13 components before 23, so those columns were reordered.

Expansion is in ppm/K. For tables expressed in 10⁻⁵ per °C, multiply the printed coefficient by 10. Conductivity is in W/(m·K) and specific heat in J/(kg·K). Only the five plate rows giving density were retained. The roll study explicitly holds density, specific heat and Poisson ratio constant. Its increase in E between 300 and 400 °C follows Table 2. The expansion reference is 25 °C in that paper. GFEM’s Thermal bar uses a 20 °C reference for strain.

These are elastic subsets. They omit contact, damage, yielding, fatigue and other laws from the articles. The catalog checks accepted all 28 cases. Each directional set also produced positive axial stress under constrained positive axial strain in the bundled WebAssembly kernel at identity rotation. That test checks input compatibility only.

## Sources

The linked papers are published under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Material labels and notes were written for this index. Published values were selected, converted and reordered as described above.

- Ebadi-Jamkhaneh (2024), [Pounding Risk Assessment through Soil–Structure Interaction Analysis in Adjacent High-Rise RC Structures](https://www.mdpi.com/2075-5309/14/9/2779). Steel component model. Abaqus 6.14. 1 case.
- Chen et al. (2024), [Structural Design and Mechanical Behavior Investigation of Steel–Concrete Composite Decks of Narrow-Width Steel Box Composite Bridge](https://www.mdpi.com/2075-5309/14/4/912). Bridge FE model, material definitions. Abaqus 2022. 2 cases.
- Gao et al. (2023), [The Numerical Study for the Effect of Stiffness Matching on Wheel–Rail Curve Squeal Noise](https://www.mdpi.com/2076-3417/13/21/11615). Table 1. Abaqus 2022 complex eigenvalue study. 3 cases.
- Chang et al. (2020), [Effect of Plate Curvature on Heat Source Distribution in Induction Line Heating for Plate Forming](https://www.mdpi.com/2076-3417/10/7/2304). Table 1. Abaqus/Standard 6.14 line heating. 5 cases.
- Shevchenko et al. (2024), [The Influence of the Process Conditions on the Thermo-Mechanical Fatigue Damage of the Rolls in the Twin-Roll Casting Process of Aluminum Alloys](https://www.mdpi.com/2504-4494/8/4/149). Section 2.1.1 and Table 2. Abaqus 2020 plane strain. 8 cases.
- Jing et al. (2025), [Dynamic Characteristics and Parameter Optimization of Floor Vibration Isolation Systems for Metro-Induced Vibrations in Over-Track Buildings](https://www.mdpi.com/2075-5309/15/18/3260). Table 8. Abaqus dynamic explicit model. 3 cases.
- Zhang et al. (2019), [Compression Shear Properties of Adhesively Bonded Single-Lap Joints of C/C Composite Materials at High Temperatures](https://www.mdpi.com/2073-8994/11/12/1437). Table 1. Abaqus 6.14 joint model. 3 cases.
- Zhi et al. (2024), [Ultrasonic Welding of Acrylonitrile–Butadiene–Styrene Thermoplastics without Energy Directors](https://www.mdpi.com/1996-1944/17/15/3638). Table 1. Abaqus ultrasonic welding model. 1 case.
- Navadeh et al. (2021), [Finite Element Analysis of Wind Turbine Blade Vibrations](https://www.mdpi.com/2571-631X/4/2/20). Tables 2–3. Abaqus S4R wind turbine blade model. 2 cases.
