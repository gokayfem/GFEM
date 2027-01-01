'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const root = path.join(__dirname, '..')
const unit = path.join(root, 'tests/unit')
const tests = [
  'tests/unit/check-mechanics.js',
  ...fs.readdirSync(unit).filter(n => /^test-.*\.js$/.test(n)).sort().map(n => 'tests/unit/' + n)
]
if (!process.argv.includes('--wasm-only')) tests.push('tests/native/test-cli.js')
const failed = []
for (const file of tests) {
  console.log('\n' + file)
  const result = spawnSync(process.execPath, [file], { cwd: root, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) failed.push(file)
}
if (failed.length) {
  console.error('\nFailed checks:\n' + failed.join('\n'))
  process.exitCode = 1
} else {
  console.log('\nVerification passed (' + tests.length + ' files)')
}
