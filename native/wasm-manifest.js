'use strict'
// Records which Blood sources produced gfem.wasm.
// node native/wasm-manifest.js --write | --verify
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')

const manifest = 'wasm-manifest.json'
const sha256 = data => createHash('sha256').update(data).digest('hex')

function sources(dir, prefix = '') {
  const found = []
  for (const entry of fs.readdirSync(path.join(dir, prefix), { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const name = prefix + entry.name
    if (entry.isDirectory()) found.push(...sources(dir, name + '/'))
    else if (entry.name.endsWith('.blood')) found.push(name)
  }
  return found
}

function compute(dir = __dirname) {
  const files = sources(dir).sort()
  if (!files.length) throw Error('No .blood sources in ' + dir)
  const hash = createHash('sha256')
  for (const file of files) {
    // Latin-1 keeps every byte intact while line endings are normalized.
    const text = fs.readFileSync(path.join(dir, file), 'latin1').replace(/\r\n?/g, '\n')
    hash.update(file + '\0' + sha256(Buffer.from(text, 'latin1')) + '\n')
  }
  return {
    algorithm: 'sha256',
    sourceFiles: files.length,
    sources: hash.digest('hex'),
    wasm: sha256(fs.readFileSync(path.join(dir, 'gfem.wasm')))
  }
}

function write(dir = __dirname) {
  const data = compute(dir)
  fs.writeFileSync(path.join(dir, manifest), JSON.stringify(data, null, 2) + '\n')
  return data
}

function verify(dir = __dirname) {
  const hint = ' Rebuild with native/build.sh --wasm-only or native/build.ps1 and commit gfem.wasm with ' + manifest + '.'
  const file = path.join(dir, manifest)
  if (!fs.existsSync(file)) throw Error('Missing native/' + manifest + '.' + hint)
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
  const actual = compute(dir)
  if (saved.algorithm !== actual.algorithm) throw Error('Unsupported algorithm in native/' + manifest + '.' + hint)
  if (saved.sources !== actual.sources || saved.sourceFiles !== actual.sourceFiles)
    throw Error('Blood sources changed since gfem.wasm was built.' + hint)
  if (saved.wasm !== actual.wasm) throw Error('gfem.wasm does not match native/' + manifest + '.' + hint)
  return actual
}

module.exports = { compute, write, verify }
if (require.main === module) {
  const mode = process.argv[2]
  if (process.argv.length !== 3 || !['--write', '--verify'].includes(mode)) {
    console.error('Usage: node native/wasm-manifest.js --write | --verify')
    process.exitCode = 1
  } else {
    try {
      const data = mode === '--write' ? write() : verify()
      console.log((mode === '--write' ? 'Wrote' : 'Verified') + ' native/' + manifest + ' (' + data.sourceFiles + ' sources)')
    } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }
  }
}
