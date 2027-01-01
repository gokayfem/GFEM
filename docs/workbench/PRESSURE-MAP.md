# Measured surface pressure

For a static Elements model, provide one signed pressure in MPa at each distinct
node in a named group of exterior solid faces. IDs are zero-based indices into
the current model's nodes array. Positive pressure pushes into the solid and
negative pressure pulls outward. Coordinates are in mm and loads in N.

```js
const pressure = require('./src/project/pressure-map')
const { model, options } = pressure.example()
const loaded = pressure.compile(model, options.pressureMaps)
const result = require('./src/mechanics/elements').solve(loaded)
```

The browser API is `GFEMPressureMap`. For the example mesh the input is

```json
[{"group":"Tip","values":[[16,-0.5],[17,0.5],[18,0.5],[19,3.5]]}]
```

The tip spans 40 mm in Y and 24 mm in Z. Its integrated force is
(-960, 0, 0) N and its moment about the origin is (0, -3840, 6400) N mm.
The nonzero moments arise from the pressure gradient.

Each triangle uses linear interpolation and three integration points. Each
quadrilateral uses bilinear interpolation and a 2 by 2 Gauss rule. At each
point the contribution to node i is the negative interpolated pressure times
the shape function Ni, quadrature weight and outward oriented area vector.
The owning cell supplies the face orientation. Warped quads use the local
normal at each point. The loads stay fixed on the reference geometry.

The compiler returns a deep copy with one nodal load appended per touched
node. Existing loads remain active. Distinct maps may meet at nodes, with
independent values on each side. Faces may occur only once across all maps.
Missing, repeated, nonfinite or extraneous samples are errors. Interior faces,
partial faces, higher-order traces, plane edges and shell faces are unsupported.
Reassign samples after remeshing. Compile once from the original model to
avoid applying the same loads twice.

Run `node tests/unit/test-pressure-map.js` to verify forces, moments and reactions.
