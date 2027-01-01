# Offline media export

Load web/media/media-export.js in a browser. The module creates no downloads or network requests.

```js
const blob = await GFEMMovie.encode({
  canvas, format: 'webm', fps: 30, frames: 120,
  draw: async index => renderOpaqueFrame(index),
  progress: (done, total) => updateCounter(done, total),
  signal: controller.signal
})
```

Render onto a fixed-size opaque canvas in draw. The callback receives each zero-based index once in order. The exporter waits for draw, captures the canvas and reports one-based progress. WebM progress counts frames submitted to the encoder. Await the returned Blob before saving. Aborting closes the encoder and rejects the operation at a frame boundary or during a flush. A pending draw or PNG capture must return before cancellation completes.

- WebM uses secure-context WebCodecs, preferring software VP8 with VP9 as a fallback. Current Edge on Windows supports local file export. Unsupported contexts receive an error suggesting PNG ZIP. The video is silent and lossy. Frames use index-derived timestamps rounded to 100 microseconds in WebM, with explicit duration, nominal frame duration, a seek table and indexed key frames at most two seconds apart. Wall-clock render speed does not change playback. Codec output bytes may vary by browser and encoder.
- Use format `zip` to store lossless PNGs from frame-000001.png onward. This requires no WebCodecs. ZIP timestamps are fixed. The image sequence has no embedded playback rate.
- Limits are 1–120 fps, 1–65,534 frames, 4,096 pixels per side, 8,294,400 pixels per image and 160 MiB of output including a conservative allowance for WebM headers. Video flushes every one to eight frames, budgeting 48 MiB of raw RGBA per batch. ZIP processes one image at a time. Blob parts retain compressed data without a final full-size JavaScript buffer. Browser codec, canvas and rendering memory are outside this budget.

Run `node tests/browser/ui-media-export.cjs` with Node 22+, Playwright and Edge. PLAYWRIGHT_MODULE and BROWSER_CHANNEL override the defaults. This checks synthetic frames on a temporary local page, progress, seek playback, abort, fallback, ZIP structure and checksums. With ffprobe on PATH it also decodes the movie and checks every timestamp, frame count, dimensions, keyframes and duration.

## Cantilever topology sequence

The built-in source in web/media/media-topology.js runs 48 optimality-criteria updates after an initial uniform solve. Its 80 × 32 unit-square Quad4 elements use plane stress, unit thickness, solid modulus 1 and Poisson ratio 0.3. The left edge is fixed and the right midpoint carries a unit load. The default is downward. The angle control rotates it by up to 60° in either direction, positive toward +X. The Blood element kernel supplies the unit stiffness and its sparse direct solver computes equilibrium for each iterate.

The design range is 0.001–1, with a row-normalized radius-2.1 cone filter on cell centers. The filtered density determines both the mean volume constraint (25–70% target) and SIMP modulus 0.000001 + 0.999999 ρ³. Each update backpropagates the compliance and volume derivatives through the filter, limits design changes to 0.2 and bisects the multiplier. Compliance is load times displacement for the filtered domain. A fixed iteration count does not guarantee an optimum.

For viewing, the density is averaged onto corners and clipped along interpolated contours. The threshold starts at the smaller of 0.45 and 80% of target density and reaches 0.5 at iteration 12. The six-unit extrusion is illustrative. Its volume, connectivity and stiffness can differ from the analyzed density field. Exported surfaces need separate design verification.

Run `node tests/unit/test-media-topology.js` for endpoint targets, cancellation, volume, compliance and surface checks. At 42% material the full-model band solve checks the sparse result against both displacement and twice the strain energy. The test checks paired opposite edge directions for every iteration and detects through-holes via Euler characteristic.
