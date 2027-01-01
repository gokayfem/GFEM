# Engineering inputs from COMSOL 6.4 examples

[examples.json](examples.json) contains 38 sets of scalar elastic inputs from public model instructions. Each record links to the model and identifies the component, phase or loading context in its note. These are individual example parameters. The separate [COMSOL index](COMSOL.md) lists library names. No commercial property database was imported.

Use the model suffix when selecting materials. For example, the [piezoacoustic membrane](https://doc.comsol.com/6.4/doc/com.comsol.help.models.sme.piezoacoustic_transducer/piezoacoustic_transducer.html) and the [5G connector](https://doc.comsol.com/6.4/doc/com.comsol.help.models.rf.cavity_filter_5g/cavity_filter_5g.html) use different brass inputs. Neither identifies a universal brass grade.

## Units

- Young’s modulus `E` is in MPa. Multiply GPa by 1,000 or divide Pa by 1,000,000. Poisson’s ratio `nu` is dimensionless.
- Density `rho` is in tonnes/mm³. Multiply kg/m³ by 10⁻¹² or g/cm³ by 10⁻⁹.
- Linear expansion `alpha` is in ppm/K. Multiply 1/K by 10⁶. Conductivity `k` uses W/(m·K) and specific heat `cp` uses J/(kg·K). Missing fields stay absent.

## Complete inputs for Thermal

These seven examples have all six constants in the same source. In the cavity filter, mechanical and heat inputs appear in separate study steps.

- [Brass (5G cavity filter)](https://doc.comsol.com/6.4/doc/com.comsol.help.models.rf.cavity_filter_5g/cavity_filter_5g.html)
- [FR4-like coax dielectric (5G cavity filter)](https://doc.comsol.com/6.4/doc/com.comsol.help.models.rf.cavity_filter_5g/cavity_filter_5g.html)
- [Silver (heating circuit)](https://doc.comsol.com/6.4/doc/com.comsol.help.models.heat.heating_circuit/heating_circuit.html)
- [Nichrome (heating circuit)](https://doc.comsol.com/6.4/doc/com.comsol.help.models.heat.heating_circuit/heating_circuit.html)
- [Iron (motor shaft)](https://doc.comsol.com/6.4/doc/com.comsol.help.models.acdc.pm_motor_2d_introduction/pm_motor_2d_introduction.html)
- [Titanium (bipolar plate)](https://doc.comsol.com/6.4/doc/com.comsol.help.models.sme.bipolar_plate/bipolar_plate.html)
- [Steel (rate-dependent tensile test)](https://doc.comsol.com/6.4/doc/com.comsol.help.models.nsm.strain_rate_dependent_plasticity/strain_rate_dependent_plasticity.html)

The heating circuit specifies an unusually low specific heat of 20 J/(kg·K) for nichrome. The solar panel represents glass with a modulus of 3.5 GPa and density of 1,000 kg/m³. Both entries preserve the tutorial inputs and are marked provisional. Check independent data before reusing them.

## Limits

These records support constant isotropic inputs. They omit tensor properties, fitted functions, hardening, damping, transformation kinetics, magnetic and electrical couplings, and other model-specific laws. The two [nitinol entries](https://doc.comsol.com/6.4/doc/com.comsol.help.models.nsm.sma_stent/sma_stent.html) represent separate phases. Loading either one cannot reproduce stent deployment. Confirm grade, temperature range, direction and loading regime for the intended application.

