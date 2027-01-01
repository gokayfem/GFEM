'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { spawnSync } = require('node:child_process')

const usage = 'node tools/print/slice.js part.stl|part.3mf --profile trusted.ini --slicer <absolute executable path> [--out-dir .] [--dry-run]'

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

function plan(argv) {
  const opts = new Map()
  let model
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i]
    if (opts.has(key)) throw Error('Duplicate option ' + key)
    if (key === '--dry-run') opts.set(key, true)
    else if (['--profile', '--slicer', '--out-dir'].includes(key)) {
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
  const source = input(model, ['.stl', '.3mf'])
  const profile = input(opts.get('--profile'), ['.ini'])
  const config = fs.readFileSync(profile, 'utf8')
  if (config.includes('\0') || /^\s*\[/m.test(config) || !/^\s*layer_height\s*=\s*\d/m.test(config)) {
    throw Error('Supply one exported FFF configuration with layer_height')
  }
  if (config.split(/[\r\n]/).some(line => /^\s*post[-_]process\s*=\s*\S/i.test(line))) {
    throw Error('Remove post-processing scripts from the trusted profile')
  }
  const parent = local(opts.get('--out-dir') || '.')
  if (!fs.statSync(parent).isDirectory()) throw Error('Expected an existing output directory')
  const cwd = path.join(parent, 'gfem-' + randomUUID())
  const output = path.join(cwd, 'part.gcode')
  const args = ['--export-gcode', '--load', profile, '--output', output, source]
  return { slicer, args, cwd, output, dryRun: opts.has('--dry-run') }
}

function slice(argv, spawn = spawnSync) {
  const job = plan(argv)
  if (job.dryRun) return job
  fs.mkdirSync(job.cwd, { mode: 0o700 })
  const result = spawn(job.slicer, job.args, {
    cwd: job.cwd, shell: false, windowsHide: true, stdio: ['ignore', 'inherit', 'inherit']
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('PrusaSlicer failed with ' + (result.signal || result.status))
  const stat = fs.lstatSync(job.output, { throwIfNoEntry: false })
  if (!stat?.isFile() || !stat.size) throw Error('Missing or empty G-code output at ' + job.output)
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
