# Harmonic response of linear solids

Run `node tests/unit/test-harmonic-study.js` for a one-coordinate brick with a known
frequency response, a static comparison and the cantilever sweep.

```js
const harmonic = require('./src/studies/harmonic-study')
const {model, options} = harmonic.example()
const result = harmonic.run(model, options)
console.log(result.peak, result.frequencies)
```

The example applies a total 100 N cosine force in Z to the end of a
120 mm steel cantilever. Six retained modes and 2% modal damping give
a sampled maximum of 0.60288 mm at 1070 Hz with phase −93.22°.
The first natural frequency is 1068.77 Hz on this mesh.

| Option | Meaning |
| --- | --- |
| `node`, `axis` | Zero-based probe node and displacement component (0 X, 1 Y, 2 Z) |
| `start`, `end` | Inclusive frequency limits in Hz, default start 0, required end above start |
| `steps` | Equal intervals, 1–10000, default 200. Both endpoints are sampled. |
| `count` | Number of lowest modes, default 6, at most 32 and at most the free dimension |
| `subspace` | Trial vectors for sparse modes, from `count` to the smaller of 64 and the free dimension. Defaults to the larger of twice `count` and `count + 10`, capped by the free dimension. |
| `hex8iMass` | Hex8I inertia model, `'nodal'` (default) or `'dynamic'` |
| `damping` | Nonnegative fraction of critical damping shared by all modes, default 0.02 |

Use linear 3D solids with density in tonne/mm³, dimensions in mm and
loads in N or N/mm². Supply loads on the model as in a static analysis.
All load patterns share one cosine time history. Use homogeneous supports
and equations, with no imposed strain, gravity, contact, load history or
separate modal settings. Point inertia enters the default modal solve.

For a mesh of affine Hex8I bricks with positive density, Cartesian supports
and no point inertia, set `hex8iMass: 'dynamic'` to retain three internal
displacement coordinates per cell. These count toward the free dimension
and enter mass normalization. The load projection and returned displacement
field use the nodal components of those same normalized modes. The default
Hex8I approximation uses nodal inertia and issues a mesh convergence warning.
See [Sparse modes](SPARSE-MODES.md) for solver limits.

For each mass-normalized mode φ with natural angular frequency Ω,
the complex coefficient at ω = 2πf is

```
q = (φᵀ F) / (Ω² − ω² + i 2 ζ Ω ω)
u(t) = Re[(Σ φ q) exp(i ω t)]
```

The curves give probe amplitude in mm and signed phase in degrees relative
to the cosine drive. Negative phase means lag. Phase wraps at ±180° and
is reported as zero at exactly zero amplitude. Undamped sampling at a
retained resonance raises an error.

`peak` gives the largest sampled amplitude, frequency and phase.
`U` is the entire displacement field at that frequency at the instant
of the positive probe crest. All components share the same instant.
At zero frequency the field retains the static load sign. The optional
fourth argument to `run(model, options, runtime, sample)` receives
`sample(frequency, end, getField)` at each frequency. Call `getField()`
to obtain that sample's `{U}` on demand.

Refine the frequency spacing near peaks. Narrow resonances can fall between
samples. Increase the retained mode count and refine the mesh to check
convergence. No correction for omitted modes is applied, even at DC.
For example, compare the DC sample with a static solution to assess the
contribution of higher modes.
