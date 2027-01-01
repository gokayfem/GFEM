'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { slice } = require('../../tools/print/slice')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gfem slice '))
const profile = path.join(dir, 'trusted.ini')
const model = path.join(dir, 'part & other.STL')
const opts = ['--slicer', process.execPath, '--profile', profile, '--out-dir', dir]
const never = () => assert.fail('Unexpected spawn')
try {
  fs.writeFileSync(profile, 'layer_height = 0.2\npost_process = \n')
  fs.writeFileSync(model, 'mock mesh')
  const job = slice([model, ...opts, '--dry-run'], never)
  assert.deepEqual(job.args, ['--export-gcode', '--load', profile, '--output', job.output, model])
  assert.equal(fs.existsSync(job.cwd), false)
  assert.equal(path.dirname(job.cwd), dir)
  assert.equal(path.dirname(job.output), job.cwd)
  assert.equal(path.basename(job.output), 'part.gcode')
  for (const args of [
    [model], [profile, ...opts], [model, ...opts, '--send'], [model, ...opts, '--profile', profile],
    [model, ...opts, '--out-dir'], [model, ...opts, model], ['//server/share/file.stl', ...opts],
    [model, '--slicer', 'slicer', '--profile', profile]
  ]) assert.throws(() => slice(args, never), e => e.code !== 'ERR_ASSERTION')
  const three = path.join(dir, 'mesh.3mf')
  fs.writeFileSync(three, 'mock 3mf')
  const mock = (exe, args, options) => {
    assert.equal(options.shell, false)
    assert.equal(exe, process.execPath)
    assert.equal(args.at(-1), three)
    assert.equal(args[4], path.join(options.cwd, 'part.gcode'))
    fs.writeFileSync(args[4], 'mock output', { flag: 'wx' })
    return { status: 0 }
  }
  const first = slice([three, ...opts], mock)
  assert.notEqual(first.output, slice([three, ...opts], mock).output)
  assert.throws(() => slice([model, ...opts], () => ({ status: 2 })), /failed with 2/)
  assert.throws(() => slice([model, ...opts], () => ({ status: 0 })), /Missing or empty/)
  fs.writeFileSync(profile, 'layer_height = 0.2\npost_process = custom-command')
  assert.throws(() => slice([model, ...opts], never), /post-processing/)
} finally {
  fs.rmSync(dir, { recursive: true, force: true })
}
