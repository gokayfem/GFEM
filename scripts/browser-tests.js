'use strict'
// node scripts/browser-tests.js [--shard I/N] [--jobs N] [--timeout SECONDS] [--retries N] [--list] [name...]
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { runFile, pool, cores, options } = require('./test-pool')

const root = path.join(__dirname, '..')
const directory = path.join(root, 'tests/browser')
const inputs = ['scripts', 'src', 'web', 'examples', 'materials', 'notices', 'native']

function discover(dir = directory) {
  return fs.readdirSync(dir).filter(n => /^ui-.*\.cjs$/.test(n)).map(n => n.slice(0, -4)).sort()
}

// Interleave sorted names so that related, similarly costly tests spread out.
function shard(tests, spec) {
  const match = /^(\d+)\/(\d+)$/.exec(spec)
  const index = match && +match[1], count = match && +match[2]
  if (!match || index < 1 || index > count) throw Error('Use --shard I/N with 1 <= I <= N')
  return tests.filter((_, i) => i % count === index - 1)
}

function select(tests, names) {
  if (!names.length) return tests
  const chosen = new Set()
  for (const raw of names) {
    const name = path.basename(raw).replace(/\.cjs$/, '')
    const exact = tests.filter(t => t === name || t === 'ui-' + name)
    const found = exact.length ? exact : tests.filter(t => t.includes(name))
    if (!found.length) throw Error('No browser test matches ' + raw)
    found.forEach(t => chosen.add(t))
  }
  return [...chosen].sort()
}

function newer(target, limit) {
  let stat
  try { stat = fs.statSync(target) } catch { return false }
  if (!stat.isDirectory()) return stat.mtimeMs > limit
  return fs.readdirSync(target).some(name => newer(path.join(target, name), limit))
}

function stale(output) {
  if (!fs.existsSync(output)) return true
  const built = fs.statSync(output).mtimeMs
  return inputs.some(dir => newer(path.join(root, dir), built))
}

function build(...args) {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/build-web.js'), ...args], { cwd: root, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('Build failed')
}

const needsSite = source => /\.site\b/.test(source)

async function main(argv) {
  const opts = options(argv, {
    shard: '1/1',
    jobs: Number(process.env.GFEM_BROWSER_JOBS) || Math.max(1, Math.min(4, Math.floor(cores() / 2))),
    timeout: Number(process.env.GFEM_BROWSER_TIMEOUT) || 300,
    retries: 1
  }, ['list'])
  const tests = shard(select(discover(), opts.rest), opts.shard)
  if (opts.list) { console.log(tests.join('\n')); return }
  if (!tests.length) { console.log('No browser tests in shard ' + opts.shard); return }

  const env = { ...process.env, BROWSER_CHANNEL: process.env.BROWSER_CHANNEL || 'chrome' }
  try { require.resolve(env.PLAYWRIGHT_MODULE || 'playwright', { paths: [directory] }) } catch {
    throw Error('Playwright is missing. Run npm install --no-save playwright or set PLAYWRIGHT_MODULE.')
  }
  if (env.GFEM_PREVIEW_DIR) {
    env.GFEM_PREVIEW_DIR = path.resolve(env.GFEM_PREVIEW_DIR)
    fs.mkdirSync(env.GFEM_PREVIEW_DIR, { recursive: true })
  }
  if (stale(path.join(root, 'dist/GFEM.html'))) build()
  const file = name => path.join(directory, name + '.cjs')
  if (tests.some(name => needsSite(fs.readFileSync(file(name), 'utf8'))) && stale(path.join(root, '.site/index.html')))
    build('--site')

  const jobs = Math.max(1, Math.floor(opts.jobs))
  console.log('Running ' + tests.length + ' browser tests with ' + env.BROWSER_CHANNEL + ' (' + jobs + ' at a time)')
  const attempt = name => runFile(file(name), { cwd: root, env, timeout: opts.timeout * 1000 })
  const label = r => ' (' + r.seconds.toFixed(1) + ' s)'
  let pending = []
  await pool(tests, jobs, async name => {
    const result = await attempt(name)
    console.log((result.ok ? 'PASS ' : 'FAIL ') + name + label(result))
    if (!result.ok) {
      pending.push({ name, result })
      if (opts.retries) console.log('  ' + (result.output.split('\n').find(line => /error|timed out|terminated/i.test(line)) || '').trim())
    }
  })
  // Retry one at a time on an idle machine to separate flakes from failures.
  const flaky = []
  for (let round = 0; round < opts.retries && pending.length; round++) {
    const again = []
    for (const { name } of pending.sort((a, b) => a.name < b.name ? -1 : 1)) {
      const result = await attempt(name)
      console.log((result.ok ? 'FLAKY ' : 'FAIL ') + name + ' on retry' + label(result))
      if (result.ok) flaky.push(name)
      else again.push({ name, result })
    }
    pending = again
  }
  if (flaky.length) console.log('\nPassed on retry: ' + flaky.join(', '))
  if (!pending.length) { console.log('\nBrowser tests passed (' + tests.length + ' files)'); return }
  for (const { name, result } of pending) console.error('\n--- ' + name + ' ---\n' + result.output)
  console.error('Failed browser tests:\n' + pending.map(p => p.name).join('\n'))
  process.exitCode = 1
}

if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1 })
module.exports = { discover, shard, select, needsSite, stale }
