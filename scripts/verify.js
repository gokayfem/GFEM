'use strict'
// node scripts/verify.js [--wasm-only] [--jobs N] [--timeout SECONDS] [filter...]
const fs = require('node:fs')
const path = require('node:path')
const { runFile, pool, cores, options } = require('./test-pool')

const root = path.join(__dirname, '..')
const unit = path.join(root, 'tests/unit')
const opts = options(process.argv.slice(2), {
  jobs: Number(process.env.GFEM_TEST_JOBS) || Math.min(8, cores()),
  timeout: Number(process.env.GFEM_TEST_TIMEOUT) || 300
}, ['wasm-only'])
let tests = [
  'tests/unit/check-mechanics.js',
  ...fs.readdirSync(unit).filter(n => /^test-.*\.js$/.test(n)).sort().map(n => 'tests/unit/' + n)
]
if (!opts['wasm-only']) tests.push('tests/native/test-cli.js')
if (opts.rest.length) {
  tests = tests.filter(file => opts.rest.some(part => file.includes(part)))
  if (!tests.length) throw Error('No checks match ' + opts.rest.join(' '))
}
const failed = []
pool(tests, Math.max(1, Math.floor(opts.jobs)), async file => {
  const result = await runFile(file, { cwd: root, timeout: opts.timeout * 1000 })
  process.stdout.write('\n' + file + '\n' + result.output)
  if (!result.ok) {
    console.error('FAILED ' + file + ' (' + result.seconds.toFixed(1) + ' s)')
    failed.push(file)
  }
}).then(() => {
  if (failed.length) {
    console.error('\nFailed checks:\n' + failed.sort().join('\n'))
    process.exitCode = 1
  } else {
    console.log('\nVerification passed (' + tests.length + ' files)')
  }
})
