# Material study

This study estimates a bilinear uniaxial law or evaluates a rectangular table of material states. The examples use synthetic data for testing. They have no certified design allowables.

```js
const S = require('./src/studies/material-study')
const {model,options} = S.example()       // or S.tabulated()
const r = S.run(model,options)
const coupon = S.transfer(model,options,r)
const solution = require('./src/mechanics/elements').solve(coupon)
console.log(r.material, solution.results[0].samples[0])
```

The browser worker exposes the same `GFEMMaterialStudy` API. `run` evaluates the supplied data independently of the mesh. It returns `material`, `summary`, `abscissa` and `curves`. Use `transfer` to build a new Elements model and run the structural analysis separately.

## Fit a uniaxial tensile curve

Supply `options.samples` as 4–2,000 rows of [total axial strain in mm/mm, axial stress in MPa]. Strain must increase strictly and at least four samples must have positive strain. A zero-strain sample is optional and must have zero stress. Use a single monotone, small-strain tensile loading ramp with a resolved elastic region and a yielding region. Correct instrument offsets and compliance before fitting. Supply the independently determined Poisson ratio `nu`. Optional `rho` uses tonne/mm³.

The model passes through zero and has positive elastic slope E, yield stress Y and nonnegative tangent Et smaller than E. For each split leaving two positive-strain samples on each side, the fitter tests an interior intersection between the elastic and post-yield least-squares lines, intersections fixed at the two bounding samples, and zero tangent candidates. It chooses the smallest unweighted squared stress error. Purely elastic fits and numerically indistinguishable slopes fail. The tangent must also be at least 10% below E, and the bilinear law must improve significantly on a single elastic slope. The improvement test uses the upper tail of the F(2, n − 3) distribution for n positive-strain samples, (SSE₃/SSE₁)^((n − 3)/2), where SSE₁ and SSE₃ are the squared errors of the elastic and bilinear fits. The accepted level is 0.05/(n − 3), limited to the range 0.001–0.1, to account for the searched split while keeping short data sets usable. A rejected fit raises an error. The reported RMSE and maximum absolute error are in MPa. Check residuals against the supplied samples. Sampling density affects the fit and a noisy curve can give a misleading yield point. A single outlying final sample can still resemble the onset of yielding.

The structural law uses small-strain J2 plasticity with linear isotropic hardening. The plastic modulus is H = E Et / (E − Et). For the example, E = 200,000 MPa, Y = 250 MPa and Et = 2,000 MPa give H ≈ 2,020.202 MPa. The synthetic coupon reaches 267.5 MPa at 1% total strain with free transverse contraction. This fit does not estimate Poisson ratio, cyclic hardening, failure, necking or uncertainty.

## Evaluate a fixed temperature and rate

Use `options.temperature` in °C, `options.rate` in s⁻¹ and `options.table`. The table has two strictly increasing arrays, `temperatures` and `rates`, each with 1–128 entries. Temperature must be at least −273.15 °C and rates must be positive. The rectangular `values[temperatureIndex][rateIndex]` contains objects such as

```json
{"E":200000,"nu":0.3,"rho":7.8e-9,"plastic":{"yield":250,"H":2000}}
```

All entries must include E and nu. Include rho and plastic consistently across the grid or omit either throughout. Yield and H use MPa. Interpolation is linear in temperature and logarithmic in the rate coordinate. Property values themselves interpolate linearly, including H. Inputs outside either axis fail. A singleton axis requires the exact listed value. `tabulated()` evaluates the midpoint at 120 °C and 0.01 s⁻¹ with E = 190,000 MPa, Y = 230 MPa and H = 2,000 MPa.

The curve shows monotone uniaxial response through 1% strain at the selected state. With a material link alone, all targeted elements use those constants throughout the loading history. Selecting temperature does not impose thermal expansion. Add a thermal study for a spatial temperature field. Neither path updates rates from deformation or models internal heat generation.

## Transfer and checks

Set `target` to a named material or use `"*"` for base properties on a model without named assignments. Transfer reevaluates the options, verifies the result and clones the target model. It clears the replaced catalog label. Density stays unchanged if omitted. Supply density separately when a changed material requires updated inertia. Material overrides that shadow the study, incompatible constitutive laws, restart states and absent targets are rejected.

Use three-dimensional isotropic solids. Plastic transfer needs stepped or transient loading and ordinary displacement interpolation without mixed pressure, mean strain, enhanced modes, hard contact or eigenstrain. A purely elastic table will not silently remove an existing plastic law. Start from the original model when comparing states. Preserve the study inputs alongside the transferred case for provenance.

Run `node tests/unit/test-material-study.js` and `node tests/unit/test-calibration-evidence.js`. [Tests](../../tests/unit/test-material-study.js) cover exact, noisy and perfect-plastic fits, interpolation at corners and interior points, domain rejection, base and named assignments, stale results and the axial and transverse stresses from both linked coupons.

## Temperature-dependent elastic field

Link a heat study and an elastic material table to the same linear static structural study. The heat solver supplies final nodal temperatures. The material transfer samples its table at the chosen fixed strain rate and the volume-mean temperature of each targeted cell. The table temperature setting still determines the standalone material plot. For a field link the thermal solution determines local temperatures.

```js
const S = require('./src/studies/material-study')
const H = require('./src/studies/thermal-study')
const {model, options, thermal} = S.linkedExample()
const T = H.run(model, thermal).temperature
const local = S.transferField(model, options, T)
const expanded = H.transfer(local, thermal, T)
const solution = require('./src/mechanics/elements').solve(expanded)
console.log(local.elements.map(e => e.props.E), solution.U.at(-1))
```

The four 30 mm bricks in the example span 20 °C at the root to 220 °C at the tip under steady conduction. At 0.01 s⁻¹, the material table gives 67,500, 62,500, 57,500 and 52,500 MPa for the cell means of 45, 95, 145 and 195 °C. A 60 MPa tensile traction acts at the tip. The thermal expansion coefficient is 23 ppm/K. The analytical test sets Poisson ratio to zero to isolate the axial response. Summing each cell length times [60/E + 23 × 10⁻⁶ (T − 20)] predicts 0.39705673 mm tip motion. The original example uses Poisson ratio 0.3, so transverse restraint also affects axial displacement.

`GFEMThermal.cellMeans(model, T)` integrates nodal temperatures using the element shape functions and physical volume weights. Quadratic shape functions can give a mean beyond the nodal extrema. Both the target nodal temperatures and the cell means must lie inside the table. No extrapolation is applied. The fixed rate must be within the tabulated range.

This one-way field transfer writes local E, nu and optional rho on a clone. Original material and temperature inputs remain unchanged. Only ordinary isotropic 3D elastic solids are supported. The field link rejects plastic tables, local material overrides that would conflict with transferred values, transient or stepped structural models, contact and mixed pressure. Use the original mesh for each transfer. Thermal expansion is a separate operation, additive with any preexisting eigenstrain. Refining the mesh can change the mean-temperature approximation.
