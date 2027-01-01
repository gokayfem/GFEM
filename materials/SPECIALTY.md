# Polymers, adhesives and electronics

[specialty.json](specialty.json) contains 51 isotropic model cases drawn from 19 tables in 18 engineering papers. A case identifies the study, material, application and temperature where available. Counts include repeated substances under different conditions. For instance, the solder entries describe five temperatures for a single SAC405 formulation.

## Selecting a case

Keep all inputs from the same record together. Use a temperature-specific entry as a single point. The catalog includes no interpolation, thermal cycling, creep, fracture, moisture dependence, curing or aging model. A printed filament, a solid core and a printed lattice may have very different stiffnesses. Effective isotropic board and laminate inputs also lose through-thickness and fiber-direction behavior.

All records carry a published Poisson ratio. Three entries from Abdelsalam et al. explicitly retain the authors’ assumed 0.30 for reproducing their flexural baseline. Treat these as study inputs only. For a nearly incompressible material such as the silicone coatings, verify that the element formulation avoids volumetric locking. An elastic modulus cannot capture large-strain rubber behavior.

No LDPE entry was added because a complete, unambiguous set was unavailable in the reviewed sources. The PE entry has no declared density grade. No values were inferred from related grades. Tables with incompatible units, implausible modulus scales or missing constants were excluded from the affected entries.

## Units and thermal coverage

| Field | Unit | Cases |
| --- | --- | ---: |
| E | MPa | 51 |
| nu | dimensionless | 51 |
| rho | tonne/mm³ | 51 |
| alpha | ppm/K | 17 |
| k | W/(m·K) | 23 |
| cp | J/(kg·K) | 23 |

Multiply GPa by 1000 for MPa. One N/mm² equals one MPa. Multiply kg/m³ by 10⁻¹² or g/cm³ by 10⁻⁹ for tonne/mm³. Multiply K⁻¹ by 10⁶ for ppm/K. Multiply mJ/(tonne·K) by 10⁻⁶ for J/(kg·K). The reported PEEK specific heat of 10⁹ mJ/(tonne·K) becomes 1000 J/(kg·K).

Missing fields are unknown. In the PCB reflow paper, FR-4 expansion and modulus are supplied at different temperatures. Silicon die expansion and transport data also have different temperature grids. Those entries omit expansion to avoid pairing temperatures without evidence.

## Sources

- Takamura et al. (2025), [Numerical Analysis on Optimal Adhesive Thickness in CFRP Single-Lap Joints Considering Material Properties](https://www.mdpi.com/1996-1944/18/11/2423), Table 2. 3 cases. CFRP joint adhesive model. Elastic subset only. Specific heat converted from mJ/(tonne·K).
- Gelaziene and Milasiene (2023), [Influence of the Type of Plastic and Printing Technologies on the Compressive Behavior of 3D-Printed Heel Prototypes](https://www.mdpi.com/1996-1944/16/5/1930), Table 1. 7 cases. Producer data reported for the printing study. Infill, raster and build orientation can change the effective properties.
- Rizzi et al. (2022), [Simplified Models to Capture the Effects of Restraints in Glass Balustrades under Quasi-Static Lateral Load or Soft-Body Impact](https://www.mdpi.com/2075-5309/12/10/1664), Table 2. 2 cases. Linear elastic values from the refined glass balustrade model. Loading duration and temperature affect polymer stiffness.
- Braun et al. (2021), [Mixed Mode Crack Propagation in Polymers Using a Discrete Lattice Method](https://www.mdpi.com/2073-4360/13/8/1290), Table 2. 1 case. Elastic subset from a crack propagation model. Fracture properties omitted.
- Wu et al. (2021), [Preparation and Finite Element Analysis of Fly Ash/HDPE Composites for Large Diameter Bellows](https://www.mdpi.com/2073-4360/13/23/4204), Table 2. 1 case. Bellows model input from the simulation table. Formulation-specific values.
- Latsuzbaya et al. (2024), [Thermomechanical Analysis of Thermoplastic Mono-Material Sandwich Structures with Honeycomb Core](https://www.mdpi.com/2504-477X/8/1/18), Table 1. 1 case. Polycarbonate matrix and core in a thermoforming study. The woven fabric uses separate properties.
- Jeon et al. (2022), [Analysis of Elastic Properties of Al/PET Isotropic Composite Materials Using Finite Element Method](https://www.mdpi.com/1996-1944/15/22/8007), Table 1. 1 case. PET matrix before aluminum powder addition.
- Viegas et al. (2024), [One-Way CFD/FEM Analysis of a Fish Cage in Current Conditions](https://www.mdpi.com/2077-1312/12/12/2268), Table 3. 4 cases. Net material inputs. Use separately from the structural response of the assembled net.
- Mukras (2025), [Influence of Geometric Parameters on Journal Bearing Wear: A Finite Element Analysis and Elastic Foundation Approach](https://www.mdpi.com/2076-3417/15/5/2368), Table 2. 1 case. Journal bearing simulation. Elastic input excludes wear and time-dependent deformation.
- Tomasi et al. (2026), [Analysis of a Space Mechanism Guiding System Behavior Based on Ground and Flight Testing](https://www.mdpi.com/2076-3417/16/4/1992), Table 2. 2 cases. Guiding mechanism FE model. Elastic constants only, without electrical coupling.
- Wilde et al. (2022), [Elastodynamic Behaviour of Laminate Structures with Soft Thin Interlayers: Theory and Experiment](https://www.mdpi.com/1996-1944/15/4/1307), Table 1. 3 cases. Reference values for laminate interlayers. The experimental estimates in Table 2 are separate.
- Yadav et al. (2026), [Design of Metal Leading Edge Cap Joint on Thin Wall Composite Fan Blade in Aircraft Engine](https://www.mdpi.com/2504-477X/10/3/166), Table 3. 1 case. Elastic subset of the adhesive model. The study also specifies nonlinear behavior.
- Xu and Chen (2023), [Low Frequency Attenuation Characteristics of Two-Dimensional Hollow Scatterer Locally Resonant Phonon Crystals](https://www.mdpi.com/1996-1944/16/11/3982), Table 1. 1 case. Phononic crystal host resin. The modulus column is scaled by 10¹⁰ Pa.
- Abdelsalam et al. (2026), [Topological Influence on the Flexural Mechanics of Additively Manufactured Sandwich Structures with Fiber-Reinforced Polyamide and Cellular Thermoplastic Polyurethane](https://www.mdpi.com/2073-4360/18/23/2968), Table 4. 3 cases. Study assumes ν = 0.30. E is a flexural surrogate. Density was inactive in the static baseline. Use only to reproduce the model.
- Guo et al. (2017), [Optimization of a VOC Sensor with a Bilayered Diaphragm Using FBAR as Strain Sensing Elements](https://www.mdpi.com/1424-8220/17/8/1764), Table 2. 1 case. VOC sensor film. Small-strain approximation for the 20 µm PDMS layer.
- Zou and Descamps (2022), [Method to Predict Performances of PCB Silicone Conformal Coating under Thermal Aging](https://www.mdpi.com/2076-3417/12/21/11268), Table 2. 5 cases. Silicone coating study. Temperature-specific constants, no aging evolution. Check near-incompressible locking.
- Zou and Descamps (2022), [Method to Predict Performances of PCB Silicone Conformal Coating under Thermal Aging](https://www.mdpi.com/2076-3417/12/21/11268), Table 8. 1 case. Effective chip model in the coating analysis. Use only for the 2D package approximation.
- Yan et al. (2021), [Study of Thermal Stress Fluctuations at the Die-Attach Solder Interface Using the Finite Element Method](https://www.mdpi.com/2079-9292/11/1/62), Table 1. 7 cases. Die-attach FEM study. Reported scalar inputs only. Solder entries are discrete temperature snapshots and omit creep.
- Guo et al. (2022), [Reliability Sensibility Analysis of the PCB Assembly concerning Warpage during the Reflow Soldering Process](https://www.mdpi.com/2227-7390/10/17/3055), Table 2. 6 cases. Effective reflow model values. Only thermal properties tabulated at the selected temperature or held constant are included.

The linked journal articles credit the original authors and are published under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [article attributions](ATTRIBUTIONS.md). The three Abdelsalam et al. inputs and the chip surrogate are marked provisional. This index selects numerical facts, converts units, adds descriptive names and summarizes limitations. For design decisions, verify the actual material grade and service condition against measurements or supplier data.

