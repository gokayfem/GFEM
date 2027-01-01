# Simulation pacing and visual quality

## Solver clocks

The engineering fluid run advances toward the requested end time inside its own Blood/WebAssembly worker. It checks for Pause, Reset and messages between short batches. Live Media uses a second, independent copy with nominal 60 Hz simulation boundaries. Each boundary can require many smaller solver steps. The live worker runs behind wall time when those steps are expensive.

Each worker allows one preview in flight. Acknowledging a frame permits another snapshot. Integration continues without an acknowledgment. Intermediate images may be omitted. The engineering run delivers the terminal state. Media holds up to 120 live snapshots within a target 32 MiB buffer and replays that subset by index.

The topology worker owns its own solver and transfers filtered densities. The viewer generates meshes from the latest available iteration and retains every density state for replay. Live structural load scaling updates GPU uniforms for eligible linear studies. It uses the influence field of an existing solve.

Physical and display rates are separate. The FPS readout measures preview updates. High graphics load can still compete for hardware resources, operating-system scheduling, power and memory bandwidth. Background tabs can be throttled. Capturing a snapshot costs CPU time and copying. The independent clocks remove the need to wait for painting before advancing physics.

## Edge quality

- **Smooth edges** filters silhouettes and internal edges using local contrast and coverage. Transparent pixels are blended in premultiplied color. Unlit, depth and matte passes bypass the filter.
- **Smooth shading** uses angle-weighted corner normals on shallow creases. It preserves sharper edges and avoids giving a split quad extra weight along its diagonal. The GPU reuses uploaded geometry for camera and load motion.
- **Adaptive** reduces preview resolution if updates slow and restores it when they recover. **Economy** caps the long edge at 800 pixels. **Fine** keeps more pixels and supersamples during motion. These settings leave the export dimensions and solver controls unchanged.
- **Photo** traces randomized subpixel rays. Shared crease references extend around triangle corners to avoid gaps in a highlight when a quad is split. Edge rounding changes shading, never node positions or manufacturing dimensions.

## Reproducible checks

The [browser log](https://github.com/gokayfem/GFEM/blob/4debdb12788688c992ffd7ab445b0151f4a07505/docs/reports/logs/verify-0.17-browser.txt) records the Windows Edge runs. Figures below describe specific test inputs.

| Test | Observation |
|---|---|
| `tests/browser/ui-media-fluid.cjs` | With a 650 ms renderer stall, the dam run reached 0.25 s in 206 steps and saved the same state as the unblocked run. WCSPH, PBF and simplified DFSPH also advanced during a 400 ms live stall and matched independent replays. |
| `tests/browser/ui-media-live.cjs` | Holding the first optimization preview until the last solver result arrived displayed just states 0 and 48. All 125,440 density samples and every volume and compliance value agreed with the reference. |
| `tests/browser/ui-media-load.cjs` | Compared the rotor displacement at load factors 0, 0.37 and 2 to fresh direct solves. Largest surface displacement difference below 4 × 10⁻⁹ mm. |
| `tests/browser/ui-media-aa.cjs` | Across four oblique slopes, integrated silhouette coverage error fell 27–85%. Thin-wire coverage was 98.2% of the original. Unlit, depth and matte were byte-identical with smoothing enabled or disabled. |
| `tests/unit/test-media-bvh.js` | Checked triangle hierarchy, shared edges, opposite windings and 1,000 ray intersections against brute force. |
| `tests/browser/ui-media-trace.cjs` | Verified progressive accumulation, cancellation, PNG decoding, return to the interactive renderer and unchanged project state. |

On the development PC, creating the two sets of normals for the 259,200-corner rotor took a median 140.5 ms with the initial string-keyed implementation and 44.7 ms with the typed hash table. This was a local comparison of seven timed runs in one browser after warm-up. It measures one preparation operation. It does not predict the solver speed or the frame rate of other models.
