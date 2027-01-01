# Export every emitted field frame

Use Node from the GFEM directory. List study IDs with `node tools/cli/gfem-run.js project.json`, then choose a study and a new output filename.

```sh
node tools/cli/gfem-stream.js project.json 2 fields.ndjson
```

The default runtime is native/gfem.wasm. Add `--native` in any position for the native library with the same prerequisites as tools/cli/gfem-run.js. To try the bundled moving-fluid example in a new project, run these commands.

```sh
node -e "const P=require('./src/project/project'),p=P.empty(),e=P.example('moving');P.addModel(p,e.model,'moving',e.options);require('node:fs').writeFileSync('moving.json',JSON.stringify(p),{flag:'wx'})"
node tools/cli/gfem-stream.js moving.json 2 moving.ndjson
```

Expect 361 frames including time zero. The exporter records each field callback before the viewer samples its timeline. The solver controls which steps and fields it emits. Internal iterations, linked source studies and restart state are outside this format. For a study that emits no frames, use tools/cli/gfem-run.js to save its ordinary result.

## Reading version 1

Read one UTF-8 JSON object per line in file order.

- The `header` contains `format` equal to `gfem-fields`, the parsed project, selected study ID and kind, mesh counts, units, source basename and runtime filename. SHA-256 hashes identify the original input bytes and runtime binary. The JavaScript sources are separate. Keep the matching GFEM release for reproducibility. Sharing this file shares the entire project.
- Each `frame` has a zero-based `index`, a coordinate `at` and the available fields. Arrays follow project node or element order. Nodal `U` translations use mm and any rotational components use radians. Nodal `temperature` uses °C. Element `cellPressure` uses MPa with null for solid cells.
- The final `end` contains the frame count, `abscissa` describing the coordinate and units, solver summary and any warning. Check this line and the count before accepting an export. Time uses seconds, frequency uses Hz, travel uses mm and step or increment numbers are dimensionless.

## Storage and failures

The exporter writes one record synchronously at a time. Extra memory scales with the largest record, including the project header. Solvers still retain their normal histories and preview data. Allow disk space for every emitted frame.

The destination directory must exist and support hard links. GFEM flushes and closes a temporary file there before linking it to the requested filename. Existing files are preserved, including files created during the solve. The destination is checked before solving. Solver or write errors remove the temporary file and return exit code 2 when the study did not converge, or 1 otherwise. Run with `--help` for usage. A forced termination can leave a hidden-by-name `.gfem-*.tmp` file.

Run `node tests/unit/test-gfem-stream.js` to compare all 361 example frames with the solver and exercise failure handling.
