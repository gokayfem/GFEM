'use strict'
// Structural checks only. No model execution, browser, or compiler is needed.
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const { Script } = require('node:vm')
const root = path.join(__dirname, '..')
const fail = message => { throw Error(message) }
const list = [...require('./engine-order.json'), ...require('./print-order.json')]
if (new Set(list).size !== list.length) fail('Duplicate engine module')
for (const file of list) {
  if (!file.startsWith('src/') || !fs.existsSync(path.join(root, file))) fail('Missing engine file ' + file)
}

function inspect(file) {
  const code = fs.readFileSync(file, 'utf8')
  new Script(code, { filename: file })
  const resolver = createRequire(file)
  for (const [, dep] of code.matchAll(/\brequire\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)/g)) {
    try { resolver.resolve(dep) } catch { fail(file + ' cannot resolve ' + dep) }
  }
}
function checkSources(base) {
  for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue
    const file = path.join(base, entry.name)
    if (entry.isDirectory()) checkSources(file)
    else if (/\.c?js$/.test(entry.name)) inspect(file)
    else if (/\.mjs$/.test(entry.name)) require('node:child_process').execFileSync(process.execPath, ['--check', file])
  }
}
for (const dir of ['src', 'tools', 'tests', 'scripts', 'web']) checkSources(path.join(root, dir))
// A file move must not strand the offline guides or their examples.
const guides = ['README.md']
for (const dir of ['docs', 'materials']) {
  for (const name of fs.readdirSync(path.join(root, dir), { recursive: true })) {
    if (name.endsWith('.md')) guides.push(path.join(dir, name))
  }
}
for (const guide of guides) {
  const text = fs.readFileSync(path.join(root, guide), 'utf8')
  for (const [, url] of text.matchAll(/\]\(([^\s)]+)\)/g)) {
    if (/^([a-z]+:|#)/i.test(url)) continue
    const file = decodeURIComponent(url.split('#')[0])
    if (!fs.existsSync(path.resolve(root, path.dirname(guide), file))) {
      fail(guide + ' links to missing file ' + file)
    }
  }
}
if (!WebAssembly.validate(fs.readFileSync(path.join(root, 'native/gfem.wasm')))) fail('Invalid WebAssembly module')
console.log('Module paths, guide links, script syntax, and WebAssembly format verified.')
