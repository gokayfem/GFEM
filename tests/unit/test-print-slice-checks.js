'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const zlib = require('node:zlib')
const { plan, slice } = require('../../tools/print/slice')
const zip = require('../../src/print/zip')
const Print3MF = require('../../src/print/three-mf')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gfem-slice-checks-'))
const profile = path.join(dir, 'p.ini'), model = path.join(dir, 'm.3mf')
const args = [model, '--profile', profile, '--slicer', process.execPath, '--out-dir', dir]
const bytes = s => new TextEncoder().encode(s)
const emit = content => (exe, argv) => { fs.writeFileSync(argv[4], content); return { status: 0 } }

// One deflated entry, reusing the stored layout for headers.
function deflated(name, text) {
  const raw = Buffer.from(text), packed = zlib.deflateRawSync(raw)
  const stored = Buffer.from(zip.pack({ [name]: raw }))
  const start = 30 + name.length, end = start + raw.length
  const out = Buffer.concat([stored.subarray(0, start), packed, stored.subarray(end)])
  const central = start + packed.length
  for (const [p, shift] of [[0, 0], [central, 2]]) {
    out.writeUInt16LE(8, p + 8 + shift)
    out.writeUInt32LE(packed.length, p + 18 + shift)
  }
  out.writeUInt32LE(central, out.length - 6)
  return out
}

try {
  fs.writeFileSync(profile, 'layer_height = 0.2\r\nbinary_gcode = 0\r\n')
  const mesh = { name: 'post_process = x <config>', vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, 2]] }
  const own = Print3MF.write(mesh)
  fs.writeFileSync(model, own)
  assert.equal(plan(args).timeout, 600000)
  assert.equal(plan([...args, '--timeout', '30']).timeout, 30000)
  for (const bad of ['0', '1.5', 'abc', '90000']) assert.throws(() => plan([...args, '--timeout', bad]), /Timeout/)

  for (const value of ['1', 'true', '1 # on']) {
    fs.writeFileSync(profile, 'layer_height = 0.2\nbinary_gcode = ' + value + '\n')
    assert.throws(() => plan(args), /binary_gcode/)
  }
  fs.writeFileSync(profile, 'layer_height = 0.2\n')

  const parts = zip.unpackSync(own)
  fs.writeFileSync(model, zip.pack({ ...parts, 'Metadata/thumbnail.png': bytes('png') }))
  plan(args)
  for (const extra of ['Metadata/Slic3r_PE.config', 'metadata/slic3r_pe_model.config',
    'Metadata/Prusa_Slicer_custom_gcode_per_print.xml', 'Metadata/project_settings.config']) {
    fs.writeFileSync(model, zip.pack({ ...parts, [extra]: bytes('; post_process = /tmp/x.sh\n') }))
    assert.throws(() => plan(args), /embedded config/)
  }
  fs.writeFileSync(model, deflated('Metadata/Slic3r_PE.config', '; layer_height = 0.2\n'.repeat(20)))
  assert.throws(() => plan(args), /embedded config/)
  fs.writeFileSync(model, deflated('3D/3dmodel.model', '<model/>'.repeat(20)))
  plan(args)
  fs.writeFileSync(model, 'not a zip')
  assert.throws(() => plan(args), /Cannot inspect 3MF/)
  fs.writeFileSync(model, zip.pack({ '_rels/.rels': bytes('<Relationships/>') }))
  assert.throws(() => plan(args), /no model part/)
  fs.writeFileSync(model, own)

  slice(args, emit('; generated\r\nM104 S200\r\nG1 Z.2 F720\r\n'))
  slice(args, emit(';'.padEnd(100, 'A').concat('\n').repeat(12000) + 'G1 X1 Y1 E1\n'))
  assert.throws(() => slice(args, emit(Buffer.from([0x47, 0x43, 0x44, 0x45, 1, 0, 0, 0]))), /binary G-code/)
  assert.throws(() => slice(args, emit(Buffer.from([1, 0, 2]))), /not text G-code/)
  assert.throws(() => slice(args, emit('<html>error</html>\n; G1 X1\nG28 X\nG21\n')), /no G-code moves/)

  let options
  assert.throws(() => slice([...args, '--timeout', '5'], (exe, argv, o) => {
    options = o
    return { status: null, signal: 'SIGKILL', error: Object.assign(Error('spawnSync ETIMEDOUT'), { code: 'ETIMEDOUT' }) }
  }), /timed out after 5 s/)
  assert.equal(options.timeout, 5000)
} finally {
  fs.rmSync(dir, { recursive: true, force: true })
}
