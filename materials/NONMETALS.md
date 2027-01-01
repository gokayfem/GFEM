# Nonmetal engineering inputs from journal articles

[nonmetals.json](nonmetals.json) contains 44 material cases from eight research articles and one review. The selection includes 24 manufactured material cases and 20 site-specific geological layers. A case represents a particular set of published assumptions. For example, the graded-plate and mirror studies use different Poisson ratios for silicon carbide. Keep each set together when comparing results.

## Interpretation and units

All entries have a scalar Young’s modulus E in MPa, dimensionless Poisson ratio nu and density rho in tonne/mm³. For E, multiply GPa by 1000 or divide Pa by one million. For rho, multiply kg/m³ by 10⁻¹² or g/cm³ by 10⁻⁹.

Nine entries include linear expansion alpha in ppm/K and conductivity k in W/(m·K). Six of those also supply specific heat cp in J/(kg·K). Multiply expansion in K⁻¹ by one million to obtain ppm/K. Each record takes its values from a single table. Absent fields are unknown. No intermediate value was chosen for a reported range.

Use these constants for comparisons and reproducing model inputs. Some authors used literature values, idealized layers or effective properties. For design work, confirm the actual grade, direction, temperature, moisture, processing history and test conditions. The scalar elastic approximation cannot reproduce viscoelastic relaxation, fracture, anisotropy, crushing or full material grading. The articles include numerical methods other than finite elements and one review of mirror substrates. Inclusion does not imply experimental validation of every constant.

## Sources and scope

- Yang et al. (2023), [Isogeometric Analysis for Free Vibration of Functionally Graded Plates Using a New Quasi-3D Spectral Displacement Formulation](https://www.mdpi.com/2227-7390/11/12/2660), Table 1 ([DOI](https://doi.org/10.3390/math11122660)). 3 records. Idealized constituents for graded plates. Grading requires a separate through-thickness model.
- Yu et al. (2026), [Additive Manufacturing of Lightweight Space Mirrors: A Review of Structural Design, Optical Fabrication, and Performance](https://www.mdpi.com/1424-8220/26/21/6698), Table 2 ([DOI](https://doi.org/10.3390/s26216698)). 3 records. Review values for conventional mirrors. Verify the grade and expansion interval for precision optics.
- Ferrara-Bello et al. (2021), [XYZ Micropositioning System Based on Compliance Mechanisms Fabricated by Additive Manufacturing](https://www.mdpi.com/2076-0825/10/4/68), Table 6 ([DOI](https://doi.org/10.3390/act10040068)). 3 records. Literature values for a micropositioner. Actual print stiffness depends on raster direction, infill and processing.
- Bedon et al. (2024), [Mechanical Analysis of the Quasi-Static and Dynamic Composite Action in PV Modules with Viscoelastic Encapsulant](https://www.mdpi.com/1996-1944/17/6/1317), Table 1 ([DOI](https://doi.org/10.3390/ma17061317)). 2 records. Photovoltaic module reference properties. EVA uses the variable modulus baseline only.
- Cheng et al. (2025), [Optimization of Thermal Stress in High-Power Semiconductor Laser Array Packaging](https://www.mdpi.com/2079-9292/14/16/3336), Table 1 ([DOI](https://doi.org/10.3390/electronics14163336)). 3 records. Scalar laser package layer inputs. Crystal orientation and film processing can change the response.
- Jian et al. (2025), [Thermal Damage Characterization of Detector Induced by Nanosecond Pulsed Laser Irradiation](https://www.mdpi.com/2304-6732/12/8/790), Table 1 ([DOI](https://doi.org/10.3390/photonics12080790)). 3 records. Detector layer model constants. Verify the assumed film densities before applying them to other devices. These records are marked provisional.
- Zajac et al. (2024), [Effect of Load-Bearing Wall Material on Building Dynamic Properties](https://www.mdpi.com/1996-1944/17/24/6101), Table 1 ([DOI](https://doi.org/10.3390/ma17246101)). 7 records. Equivalent wall inputs for building dynamics. Letters A–G identify study variants. Cracking, reinforcement and mortar joints require separate modeling.
- Ding et al. (2022), [Numerical Simulation of Slope Stability during Underground Excavation Using the Lagrange Element Strength Reduction Method](https://www.mdpi.com/2075-163X/12/8/1054), Table 1 ([DOI](https://doi.org/10.3390/min12081054)). 14 records. Site-specific slope model layers. Numbers identify strata or seams. The elastic subset excludes shear strength and failure.
- Zhou et al. (2021), [An Approach to Dynamic Disaster Prevention in Strong Rock Burst Coal Seam under Multi-Aquifers: A Case Study of Tingnan Coal Mine](https://www.mdpi.com/1996-1073/14/21/7287), Table 3 ([DOI](https://doi.org/10.3390/en14217287)). 6 records. Tingnan mine model parameters. Rock mass stiffness depends on site conditions. The elastic subset omits failure parameters.

These public articles are credited to their respective authors. See the linked articles for the full author lists, original tables and [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/) terms. The catalog selects numerical fields, converts units, adds descriptive case names and summarizes modeling assumptions.

