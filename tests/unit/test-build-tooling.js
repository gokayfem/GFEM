'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { runFile, pool, options } = require('../../scripts/test-pool')
const { discover, shard, select, needsSite } = require('../../scripts/browser-tests')
const { build, policy } = require('../../scripts/build-web')

const root = path.join(__dirname, '../..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

async function main() {
  const tests = discover()
  assert(tests.includes('ui-ansys-reader') && tests.includes('ui-site-build'))
  assert(!tests.some(t => /^ui-(perf-|solve-throughput)/.test(t)))
  const shards = [1, 2, 3, 4].flatMap(i => shard(tests, i + '/4'))
  assert.deepEqual(shards.sort(), tests)
  for (const bad of ['0/4', '5/4', '2', 'a/b']) assert.throws(() => shard(tests, bad), /--shard/)
  assert.deepEqual(select(['ui-project', 'ui-project-mesh'], ['project']), ['ui-project'])
  assert.deepEqual(select(['ui-project', 'ui-project-mesh'], ['tests/browser/ui-project-mesh.cjs']), ['ui-project-mesh'])
  assert.throws(() => select(tests, ['no-such-test']), /No browser test/)
  assert(needsSite(read('tests/browser/ui-shader-gallery.cjs')))
  assert(!needsSite(read('tests/browser/ui-smoke.cjs')))
  assert.deepEqual(options(['--jobs=3', '--timeout', '5', 'x'], { jobs: 1, timeout: 1 }), { jobs: 3, timeout: 5, rest: ['x'] })
  assert.throws(() => options(['--jobs', '0'], { jobs: 1 }), /Invalid/)
  assert.match(JSON.parse(read('package.json')).scripts['test:browser'], /browser-tests\.js/)

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gfem-tooling-'))
  try {
    const script = (name, code) => { const file = path.join(dir, name); fs.writeFileSync(file, code); return file }
    const good = await runFile(script('good.js', 'console.log("out");console.error("err")'), { timeout: 20000 })
    assert(good.ok && good.output.includes('out') && good.output.includes('err'))
    assert(!(await runFile(script('bad.js', 'process.exit(3)'), { timeout: 20000 })).ok)
    const hung = await runFile(script('hung.js', 'setInterval(()=>{},1000)'), { timeout: 500 })
    assert(!hung.ok && hung.timedOut && /Timed out/.test(hung.output))
    let live = 0, peak = 0
    await pool([1, 2, 3, 4, 5], 2, async () => {
      peak = Math.max(peak, ++live)
      await new Promise(r => setTimeout(r, 10))
      live--
    })
    assert.equal(peak, 2)

    const meta = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">'
    const hosted = build(dir)
    assert(hosted.includes(meta) && hosted.includes('gfemSiteEnv'))
    assert(!hosted.includes('const gfemEnvBytes="') && !hosted.includes('data:font/woff2'))
    const assets = fs.readdirSync(path.join(dir, 'assets'))
    for (const suffix of ['-data.js', '-hall.hdr', '-Diffuse.jpg', '-solid-worker.js']) {
      const name = assets.find(a => a.endsWith(suffix))
      assert(name && hosted.includes('assets/' + name), suffix)
    }
    // A hosted build must not leak state into a later offline build.
    const offline = build()
    assert(offline.indexOf(meta) > 0 && offline.indexOf(meta) < offline.indexOf('<style>'))
    assert(offline.includes('const gfemEnvBytes="') && offline.includes('data:image/webp;base64,'))
    assert(!offline.includes('gfemSiteEnv') && !offline.includes('<script src='))
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }

  const verify = spawnSync(process.execPath, ['scripts/verify.js', '--wasm-only', '--jobs', '2', 'test-preview-files'], { cwd: root, encoding: 'utf8' })
  assert.equal(verify.status, 0, verify.stderr)
  assert.match(verify.stdout, /tests\/unit\/test-preview-files\.js\n[\s\S]*Verification passed \(1 files\)/)

  assert.match(read('.gitignore'), /^\/dist\/GFEM\.html$/m)
  assert.match(read('.github/workflows/pages.yml'), /needs: verify/)
  assert.match(read('.github/workflows/verify.yml'), /workflow_call/)
  console.log('Test runners, sharding, hosted assets and security policy passed.')
}
main().catch(e => { console.error(e); process.exitCode = 1 })
