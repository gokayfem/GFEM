'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const PrintSTL = require('../../src/print/stl')
const Print3MF = require('../../src/print/three-mf')
const PrintGCode = require('../../src/print/gcode')
const { slice } = require('../../tools/print/slice')

const block = {
  name: 'GFEM block',
  vertices: [
    [0,0,0], [12,0,0], [12,8,0], [0,8,0],
    [0,0,2], [12,0,2], [12,8,2], [0,8,2]
  ],
  faces: [
    [0,2,1], [0,3,2], [4,5,6], [4,6,7],
    [0,1,5], [0,5,4], [1,2,6], [1,6,5],
    [2,3,7], [2,7,6], [3,0,4], [3,4,7]
  ]
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gfem-slicer-'))
try {
  const profile = path.join(dir, 'test.ini')
  fs.writeFileSync(profile, 'layer_height = 0.2\nfirst_layer_height = 0.2\nbinary_gcode = 0\nskirts = 0\n')
  for (const [format, writer] of [['stl', PrintSTL], ['3mf', Print3MF]]) {
    const model = path.join(dir, 'block.' + format)
    fs.writeFileSync(model, writer.write(block))
    const job = slice([model, '--profile', profile, '--slicer', '/usr/bin/prusa-slicer', '--out-dir', dir])
    const { layers, metres } = PrintGCode.read(fs.readFileSync(job.output, 'utf8'))
    assert.ok(metres > 0, format + ' missing extrusion')
    assert.equal(layers.length, 10, format + ' layer count')
    for (const [index, layer] of layers.entries()) {
      assert.ok(Math.abs(layer.z - (index + 1) * 0.2) < 0.001, `${format} unexpected Z ${layer.z}`)
      // Measure deposited paths only. Perimeter centerlines sit inside the block.
      const points = layer.segments.flat()
      for (const [axis, size] of [12, 8].entries()) {
        const coords = points.map(point => point[axis])
        const span = Math.max(...coords) - Math.min(...coords)
        assert.ok(Math.abs(span - size) < 1, `${format} Z=${layer.z} axis ${axis} span ${span} mm`)
      }
    }
    console.log(`${format} passed PrusaSlicer preview with ${layers.length} layers`)
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true })
}
