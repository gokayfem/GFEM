# Grade and condition references

[grades.json](grades.json) contains 20 elastic records for 18 named grades or materials. The sources are public technical articles, handbooks and supplier data sheets. Each record uses a single source. The catalog retains separate entries for two Inconel 625 heat treatments and two conflicting C93200 reports.

These values support preliminary modeling. Check stock condition, test method, temperature and product specification against the actual part before design use. No record supplies allowable stresses, failure criteria, plasticity or temperature-dependent material laws.

## Units and selection

* Young’s modulus E is in MPa. GPa and kN/mm² are multiplied by 1,000. Poisson’s ratio nu is dimensionless.
* Density rho is in tonne/mm³. Multiply g/cm³ by 10⁻⁹ or kg/m³ by 10⁻¹².
* Expansion alpha is in ppm/K, conductivity k in W/(m·K) and specific heat cp in J/(kg·K). Multiply J/(g·K) by 1,000. The notes distinguish expansion averages from single-temperature values.
* Aluminum 6063-T6, AISI 304 strip, AISI 316 strip and platinum have all six fields. Missing thermal fields are unknown. No values were transferred between alloys, inferred from similar grades or chosen as midpoints of ranges.

## Source register

| Grade or material | Source and condition |
| --- | --- |
| [ASTM A36 mild steel](https://www.azom.com/article.aspx?ArticleID=6117) | AZoM 6117, physical and mechanical tables. Grade-level properties. No heat treatment or test temperature specified. |
| [AISI 1018 carbon steel · cold drawn](https://www.azom.com/article.aspx?ArticleID=9138) | AZoM 9138. Mechanical table for cold-drawn stock. Conductivity is listed separately for the grade. |
| [AISI 4130 steel · normalized](https://quickparts.com/wp-content/uploads/2024/05/Steel-4130.pdf) | Quickparts sheet, p. 1. Normalized at 870 °C. E is typical for steel and ν is calculated. Normalizing temperature is a processing condition. |
| [AISI 4140 steel · annealed](https://s3.amazonaws.com/xometry.craft/files/specsheets/datasheet-AISI-4140-steel.pdf) | Xometry sheet, p. 1. A 25 mm round annealed at 815 °C, furnace cooled to 665 °C and air cooled. E is typical for steel and ν is calculated. |
| [AISI 8620 steel · 1.9 mm case](https://asm.matweb.com/search/SpecificMaterial.asp?bassnum=M862AR) | ASM M862AR, 1.9 mm case depth. E is typical for steel and ν is calculated. One homogeneous set cannot resolve the case and core. |
| [Aluminum 6063-T6](https://www.allianceorg.com/pdfs/alumext/6063t6.pdf) | Alliance 6063-T6 sheet. Linear expansion at 68 °F. The sheet lists single conductivity and specific heat values. |
| [AISI 304 stainless steel · strip](https://www.matthey.ch/fileadmin/user_upload/downloads/fichetechnique/EN/1.4301_v22E.pdf) | Lamineries Matthey 1.4301, p. 2. Baseline E and expansion. Conductivity and heat capacity at 20 °C. |
| [AISI 316 stainless steel · strip](https://www.matthey.ch/fileadmin/user_upload/downloads/fichetechnique/EN/1.4401-316_v25E.pdf) | Lamineries Matthey 1.4401, p. 2. Mean expansion over 20–100 °C. Conductivity and heat capacity at 20 °C. |
| [C93200 bearing bronze · AZoM 6294](https://www.azom.com/article.aspx?ArticleID=6294) | Bearing bronze sheet 6294, metric columns. Sheet 6552 gives a different modulus for this designation. Verify casting condition before selection. |
| [C93200 high-leaded tin bronze · AZoM 6552](https://www.azom.com/article.aspx?ArticleID=6552) | Cast alloy. Sheet 6294 gives a different modulus for this designation. Mean expansion over 0–100 °C and conductivity at 20 °C. |
| [C36000 free-cutting brass](https://www.azom.com/article.aspx?ArticleID=6391) | AZoM 6391, metric columns. Expansion over 20–300 °C and conductivity at 20 °C. Temper unspecified. |
| [Tungsten (W)](https://www.azom.com/article.aspx?ArticleID=9119) | AZoM 9119, elemental tungsten. Expansion over 20–100 °C. No alloy or product form implied. |
| [Diamond · CVD handbook](https://e6cvd.com/media/wysiwyg/pdf/Diamond_Handbook_2024.pdf) | Element Six CVD Diamond Handbook, p. 4. Scalar reference values. No crystal orientation, direction-dependent elasticity or fracture model supplied. |
| [Gold (Au)](https://www.azom.com/article.aspx?ArticleID=9083) | AZoM 9083, elemental reference. Expansion over 20–100 °C. Purity and temper unspecified. |
| [Silver (Ag)](https://www.azom.com/article.aspx?ArticleID=9282) | AZoM 9282, elemental reference. Expansion over 20–100 °C. Purity and temper unspecified. |
| [Palladium (Pd)](https://www.azom.com/article.aspx?ArticleID=9234) | AZoM 9234, elemental reference. Expansion over 20–100 °C. Purity and temper unspecified. |
| [Platinum (Pt)](https://www.azom.com/article.aspx?ArticleID=9235) | AZoM 9235, elemental platinum property table. Expansion at 20 °C. Purity and temper unspecified. |
| [Inconel 625 · annealed](https://www.specialmetals.com/documents/technical-bulletins/inconel/inconel-alloy-625.pdf) | Special Metals, Tables 2 and 4. Dynamic modulus and ν at 21 °C, annealed hot-rolled rod. Grade-level density and 21 °C heat capacity. |
| [Inconel 625 · solution-treated](https://www.specialmetals.com/documents/technical-bulletins/inconel/inconel-alloy-625.pdf) | Special Metals, Tables 2 and 4. Dynamic modulus and ν at 21 °C, solution-treated hot-rolled rod. Grade-level density and 21 °C heat capacity. |
| [Inconel 725 · UNS N07725](https://www.azom.com/article.aspx?ArticleID=7703) | AZoM 7703, physical and mechanical tables. Expansion over 21–100 °C. No heat treatment specified for these constants. |

## Interpretation limits

* The 4130, 4140 and 8620 sheets report conventional steel stiffness and a calculated Poisson ratio. Their matching values do not establish interchangeable properties. The indexed ASM M862AR excerpt supplied the 8620 constants and 1.9 mm case depth. Direct retrieval of the ASM page timed out, so the 8620 record is marked provisional.
* The two AZoM C93200 articles report 100 and 117 GPa for Young’s modulus. Neither establishes why the values differ. Keep each article’s data together and verify the selected value with the casting supplier. Both records are marked provisional.
* The Special Metals measurements distinguish annealed and solution-treated Inconel 625. The conductivity data have their own heat-treatment condition, so these records omit conductivity.
* The Element Six diamond entry uses one scalar pair from the handbook. Crystal-specific calculations require additional directional information. The reported modulus is 1,050 GPa. Respect any solver-specific input limits.
