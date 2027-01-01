# Running several studies in one process

Run these commands from the extracted GFEM directory. The first lists study IDs. The next two repeat the bracket study to check reuse with each backend.

~~~sh
node tools/cli/gfem-run.js examples/bracket.gfem.json
node tools/cli/gfem-batch.cjs examples/bracket.gfem.json runs.json 2 2
node tools/cli/gfem-batch.cjs examples/bracket.gfem.json native-runs.json 2 2 --native
~~~

For your own project, supply a new output path followed by 1 to 64 positive decimal study IDs, separated by spaces. A sequence such as `5 2 5` runs study 5, then 2, then 5 again. The default backend uses WebAssembly. The optional `--native`, accepted in any position, uses available native kernels through Koffi. Both paths use JavaScript study drivers.

The batch parses the project once and executes each request in order in one solver session. Group compatible static solid load cases together to reuse the previous operator and factorization. A nonstructural study clears the cache. Ineligible or oversized operators can still solve without reuse. Every request computes fresh results.

## Reading the output

The JSON file stores the backend and project once. Each entry in the ordered runs array contains the study ID, elapsedMs for execution alone, the full result as in tools/cli/gfem-run.js, and stats. When available, stats reports reused, retained, prepareMs, buildMs and recoverMs. The first run may include lazy initialization. A null stats value means session measurements were unavailable.

Standard output reports run count, number of reuses, output bytes, total elapsedMs including project loading and output, and whether any convergence target was missed. Exit code 0 indicates success. Code 2 preserves all results when a target was missed. Code 1 indicates an error and stops the batch.

All tools in tools/cli share these conventions. `--help` or `-h` prints usage and exits 0. Unknown `--` options and empty arguments are errors. Study IDs must be positive decimal integers. gfem-run.js checks that its output path is new and that the parent directory exists before solving. Exit code 2 always means a missed convergence target and code 1 any other error.

Input is limited to 32 MiB and output to 512 MiB. All IDs are checked before creating the output file. Existing paths are refused. Results are written one at a time, so allow memory for at least one full result and its JSON encoding. The command attempts to remove incomplete output on errors. An interrupted process may leave a partial file.

Run `node tests/unit/test-gfem-batch.js` or `node tests/unit/test-gfem-batch.js --native` to compare results against independent solves and check ordering, reuse, error handling and file protection.
