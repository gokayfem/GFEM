# Scalar quantity reference

`src/materials/quantities.js` exports `GFEMQuantity` in the browser and `require('./src/materials/quantities')` in Node. Each family has one base unit, listed first in `families[kind].units`. A field may choose a different default. For example, the material card accepts bare density in kg/m³ and stores density in t/mm³.

| Family key | Base | Other symbols | Additional spellings |
|---|---|---|---|
| length | mm | cm, m, km, µm, nm, in, ft, yd, mil | um, μm, inch, inches, ", feet, foot, ' |
| force | N | mN, kN, MN, lbf, kip, kgf | kips |
| stress | MPa | Pa, kPa, GPa, N/mm², bar, psi, ksi | N/m², kN/m², kN/mm², lbf/in², kip/in² |
| moment | N·mm | N·m, kN·mm, kN·m, lbf·in, lbf·ft, kip·in, kip·ft | Nmm, Nm, kNm, in·lbf, ft·lbf |
| energy | N·mm | N·m, kN·mm, kN·m, lbf·in, lbf·ft, kip·in, kip·ft, mJ, J, kJ, MJ, Wh, kWh, Btu | Nmm, Nm, kNm, in·lbf, ft·lbf |
| density | t/mm³ | kg/m³, g/cm³, kg/mm³, lb/in³, lb/ft³ | lbm/in³, lbm/ft³ |
| area | mm² | cm², m², in², ft² | |
| volume | mm³ | cm³, m³, L, in³, ft³ | mL, cc |
| angle | rad | °, rev | deg, degree, degrees |
| temperature | °C | K, °F | C, F, degC, degF |
| deltaTemperature | K | °C, °F | C, F, degC, degF |
| time | s | ms, µs, min, h | us, μs, sec, hr |
| speed | mm/s | m/s, km/h, in/s, ft/s, mph | |
| acceleration | mm/s² | m/s², in/s², ft/s², g | |
| mass | t | kg, g, lb, oz | lbm, lbs, tonne |
| frequency | Hz | kHz, MHz, rpm, rad/s | 1/s, rev/min |
| stiffness | N/mm | N/m, kN/m, kN/mm, lbf/in, kip/in | |
| power | W | mW, kW, MW, Btu/h, hp | J/s |
| heatFlux | W/m² | kW/m², W/mm², Btu/(h·ft²) | |
| conductivity | W/(m·K) | W/(mm·K), Btu/(h·ft·°F) | W/m/K, W/mm/K, W/(m·°C) |
| specificHeat | J/(kg·K) | kJ/(kg·K), J/(g·K), Btu/(lb·°F) | J/kg/K, kJ/kg/K, J/(kg·°C) |

## Syntax

- Enter one signed or unsigned decimal, optionally followed by an exponent and a unit. Examples include `-.5`, `2.1e5 MPa`, `68°F` and `12 1/s`. Separate a numeric suffix such as `1/s` from the value with a space.
- Symbols are case-sensitive. Use a decimal point. The scalar parser rejects commas, grouping separators, fractions, arithmetic and compound entries such as `1 ft 6 in`. Editors for histories and CSV split their lists before parsing each value.
- In listed units, `*` and `⋅` can replace `·`. Spaces around product signs and slashes are optional. Write squares as `²`, `^2` or `2` and cubes as `³`, `^3` or `3`. For example, `kg/m3` and `W/(mm*K)` work.
- The family controls interpretation. In mass, `g` means gram. In acceleration it means standard gravity. Stress includes pressure. Moment accepts force times distance, while joules belong to energy.

## API

| Call | Result |
|---|---|
| `read(text, kind, defaultUnit)` | Returns `{value, unit, explicit}` in the input scale. The symbol is normalized and `explicit` indicates a suffix. |
| `convert(number, kind, from, to)` | Returns the numeric value in the target unit. |
| `parse(text, kind, defaultUnit, to = defaultUnit)` | A suffix overrides the input unit. Without a fourth argument the result uses the field default. |

`parse('68 °F', 'temperature', '°C')` returns 20. For a temperature **difference**, `parse('18 °F', 'deltaTemperature', 'K')` returns 10. Only absolute temperatures use offsets. Physical range checks, including lower temperature limits, belong to the calling editor or solver.

Invalid numbers, unknown families, incompatible units, overflow and nonzero magnitudes that underflow to zero raise errors. Results use JavaScript double precision. Allow for rounding when comparing converted values.

## Conventions and checks

The inch is 25.4 mm, the avoirdupois pound is 0.45359237 kg, and standard gravity is 9.80665 m/s². A kip is 1000 lbf. The module uses mechanical horsepower (550 ft·lbf/s) and the International Table Btu. See [NIST SP 811, Appendix B.8](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8) for conversion factors.

Run `node tests/unit/test-quantities.js` to check known values, round trips for all listed unit pairs, syntax, error handling and the browser export.
