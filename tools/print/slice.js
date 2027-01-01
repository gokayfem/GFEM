'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { spawnSync } = require('node:child_process')
const zip = require('../../src/print/zip')

const usage = 'node tools/print/slice.js part.stl|part.3mf --profile trusted.ini --slicer <absolute executable path> [--out-dir .] [--timeout 600] [--dry-run]'
// Geometry, package plumbing and thumbnails only. Anything else may carry slicer settings.
const geometryPart = /^(?:\[Content_Types\]\.xml|(?:.*\/)?_rels\/[^/]*\.rels|.+\.(?:model|png|jpe?g))$/i

function local(value) {
  const file = path.resolve(value)
  if (/^[\\/]{2}/.test(value) || /^[\\/]{2}/.test(file) || /[\x00-\x1f:]/.test(file.slice(path.parse(file).root.length))) {
    throw Error('Expected a local filesystem path')
  }
  return file
}

function input(name, extensions) {
  const file = local(name)
  if (!extensions.includes(path.extname(file).toLowerCase())) throw Error('Expected ' + extensions.join(' or '))
  const stat = fs.lstatSync(file)
  if (!stat.isFile() || !stat.size) throw Error('Expected a nonempty regular file: ' + file)
  return file
}

function inspect3MF(file) {
  if (fs.statSync(file).size > 128 * 1024 * 1024) throw Error('3MF exceeds 128 MiB')
  let parts
  try {
    parts = Object.keys(zip.unpackSync(fs.readFileSync(file)))
  } catch (error) {
    throw Error('Cannot inspect 3MF package: ' + error.message)
  }
  const extra = parts.find(part => !geometryPart.test(part))
  if (extra) throw Error('Remove embedded config from the 3MF or export geometry only. Unsupported part: ' + extra)
  if (!parts.some(part => /\.model$/i.test(part))) throw Error('3MF package has no model part')
}

// Accept only text G-code that contains at least one move.
function inspectGCode(file) {
  const fd = fs.openSync(file, 'r')
  try {
    const buffer = Buffer.alloc(1024 * 1024)
    let carry = '', first = true, n
    while ((n = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      const chunk = buffer.subarray(0, n)
      if (first && chunk.toString('latin1', 0, 4) === 'GCDE') throw Error('Slicer produced binary G-code at ' + file)
      first = false
      if (chunk.includes(0)) throw Error('Slicer output is not text G-code: ' + file)
      const text = carry + chunk.toString('latin1')
      if (/^[ \t]*(?:N\d+[ \t]*)?G0*[0-3](?![\d.])[^\r\n;]*[XYZE][ \t]*[-+.\d]/im.test(text)) return
      carry = text.slice(-4096)
    }
  } finally {
    fs.closeSync(fd)
  }
  throw Error('Slicer output contains no G-code moves: ' + file)
}

function plan(argv) {
  const opts = new Map()
  let model
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i]
    if (opts.has(key)) throw Error('Duplicate option ' + key)
    if (key === '--dry-run') opts.set(key, true)
    else if (['--profile', '--slicer', '--out-dir', '--timeout'].includes(key)) {
      const value = argv[++i]
      if (!value || value.startsWith('-')) throw Error('Missing value for ' + key)
      opts.set(key, value)
    } else if (!model && !key.startsWith('-')) model = key
    else throw Error('Unexpected argument ' + key)
  }
  const executable = opts.get('--slicer')
  if (!model || !opts.has('--profile') || !executable) throw Error(usage)
  if (!path.isAbsolute(executable) || (process.platform === 'win32' && !/^[a-z]:[\\/].+\.exe$/i.test(executable))) {
    throw Error('Supply the absolute path to a trusted PrusaSlicer executable')
  }
  const slicer = local(executable)
  if (!fs.statSync(slicer).isFile()) throw Error('Expected a slicer executable')
  fs.accessSync(slicer, fs.constants.X_OK)
  const seconds = opts.get('--timeout') ?? '600'
  if (!/^[1-9]\d{0,4}$/.test(seconds) || Number(seconds) > 86400) throw Error('Timeout must be 1 to 86400 whole seconds')
  const source = input(model, ['.stl', '.3mf'])
  const profile = input(opts.get('--profile'), ['.ini'])
  const config = fs.readFileSync(profile, 'utf8')
  if (config.includes('\0') || /^\s*\[/m.test(config) || !/^\s*layer_height\s*=\s*\d/m.test(config)) {
    throw Error('Supply one exported FFF configuration with layer_height')
  }
  if (config.split(/[\r\n]/).some(line => /^\s*post[-_]process\s*=\s*\S/i.test(line))) {
    throw Error('Remove post-processing scripts from the trusted profile')
  }
  for (const line of config.split(/[\r\n]/)) {
    const binary = /^\s*binary[-_]gcode\s*=(.*)$/i.exec(line)
    if (binary && !/^(?:0|false)$/i.test(binary[1].trim())) throw Error('Disable binary_gcode in the profile. Only text G-code is supported')
  }
  if (path.extname(source).toLowerCase() === '.3mf') inspect3MF(source)
  const parent = local(opts.get('--out-dir') || '.')
  if (!fs.statSync(parent).isDirectory()) throw Error('Expected an existing output directory')
  const cwd = path.join(parent, 'gfem-' + randomUUID())
  const output = path.join(cwd, 'part.gcode')
  const args = ['--export-gcode', '--load', profile, '--output', output, source]
  return { slicer, args, cwd, output, timeout: Number(seconds) * 1000, dryRun: opts.has('--dry-run') }
}

function slice(argv, spawn = spawnSync) {
  const job = plan(argv)
  if (job.dryRun) return job
  fs.mkdirSync(job.cwd, { mode: 0o700 })
  const result = spawn(job.slicer, job.args, {
    cwd: job.cwd, shell: false, windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'],
    timeout: job.timeout, killSignal: 'SIGKILL'
  })
  if (result.error?.code === 'ETIMEDOUT') throw Error('PrusaSlicer timed out after ' + job.timeout / 1000 + ' s')
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('PrusaSlicer failed with ' + (result.signal || result.status))
  const stat = fs.lstatSync(job.output, { throwIfNoEntry: false })
  if (!stat?.isFile() || !stat.size) throw Error('Missing or empty G-code output at ' + job.output)
  inspectGCode(job.output)
  return job
}

module.exports = { plan, slice }
if (require.main === module) {
  try {
    const argv = process.argv.slice(2)
    if (argv.length === 1 && argv[0] === '--help') console.log(usage)
    else {
      const job = slice(argv)
      console.log(job.dryRun ? JSON.stringify(job, null, 2) : job.output)
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
