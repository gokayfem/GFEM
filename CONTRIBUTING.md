# Contributing to GFEM

## Report a bug

Open an [issue](https://github.com/gokayfem/GFEM/issues/new/choose) with the bug report template. Include the units you used and the smallest case that shows the problem. Keep confidential models and unlicensed datasets out of issues and pull requests. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Set up

Use Node.js 22 or later (24 recommended). GFEM has no runtime npm dependencies.

```sh
npm run check
npm run build
npm test
```

`npm run build` writes `dist/GFEM.html`. That file is not committed. `npm run test:browser` runs the whole browser suite and needs Playwright. To rebuild the Blood kernels, see [Verify and rebuild](docs/GUIDE.md#verify-and-rebuild).

## Make a change

- Solver kernels are written in Blood under `native/` and compiled to WebAssembly and native code. Shared physics and study logic live in `src/`, and the interface lives in `web/`.
- Register new engine modules in `scripts/engine-order.json` or `scripts/print-order.json`.
- Keep existing saved projects and the shipped examples loadable.
- Preserve each file's line endings. The repository stores files byte for byte.

## Test

- With a solver change, include a small reproducible case, its units and an expected result from an analytical solution or an independent reference.
- Add unit tests as `tests/unit/test-<topic>.js`. They are plain Node scripts using `assert`.
- Add browser tests as `tests/browser/ui-<topic>.cjs`.

## Document

Update the guide for any behavior you change, link new guides from the [documentation index](docs/README.md) and note user-visible changes in the [changelog](CHANGELOG.md). `npm run check` verifies local links in the guides.

## License

Contributions of original code are accepted under the [MIT License](LICENSE). Include the source and license for any third-party code, asset or material data.
