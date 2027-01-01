# Build, test and release

GFEM needs Node.js 22 or newer. CI tests Node 24 on Linux and Windows and Node 22 on Linux.

## Build outputs

`npm run build` writes the self-contained offline page to `dist/GFEM.html`. Git ignores this file, so build it after cloning and after changing sources.

`npm run build:site` writes the hosted version to `.site/`. Example meshes and the material library move to a separately cached script that loads before the application. Fonts load on demand. The rock textures, the workshop environment map and the Manifold solid kernel download only when a feature first needs them. The same command writes the offline page to `.site/GFEM.html`, which the About panel links to.

Both pages carry a Content Security Policy in a `<meta>` tag. Network requests are limited to the page's own origin, `blob:` and `data:` URLs, and the Assistant companion's WebSocket on `ws://127.0.0.1`.

## Checks

```sh
npm run check
npm test
npm run test:browser
```

`npm run check` also rejects two bundled files that assign the same `globalThis` export.

`npm test` runs unit tests in parallel and prints each file's output together. `--jobs N` sets concurrency and `--timeout SECONDS` limits each file (default 300). Extra words select matching files, for example `npm test -- test-hertz`.

`npm run test:browser` runs every `tests/browser/ui-*.cjs` file and rebuilds stale output first. Install Playwright with `npm install --no-save playwright` or point `PLAYWRIGHT_MODULE` at an existing copy. `BROWSER_CHANNEL` defaults to `chrome`. A failed test is retried once on its own. Set `GFEM_PREVIEW_DIR` to keep screenshots.

```sh
npm run test:browser -- --shard 1/4 --jobs 2 --timeout 300
npm run test:browser -- ui-smoke ui-project
npm run test:browser -- --list
```

Timing scripts live in `tests/benchmarks/` and stay out of the regression run.

## Publishing

On each push to `main`, the [publish workflow](../../.github/workflows/pages.yml) runs the [regression checks](../../.github/workflows/verify.yml) and deploys to GitHub Pages only when they pass. Pushing a `v*` tag runs the [release workflow](../../.github/workflows/release.yml), which attaches `GFEM.html` to that tag's GitHub release.
