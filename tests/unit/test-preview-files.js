'use strict'
// Inspect the animation container without decoding or rendering any frames.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

function check(name, animated) {
  const data = fs.readFileSync(path.resolve(__dirname, '../..', name))
  assert.equal(data.toString('ascii', 0, 4), 'RIFF')
  assert.equal(data.toString('ascii', 8, 12), 'WEBP')
  assert.equal(data.readUInt32LE(4) + 8, data.length)
  let frames = 0, duration = 0, repeats
  for (let i = 12; i < data.length;) {
    const type = data.toString('ascii', i, i+4)
    const size = data.readUInt32LE(i+4)
    i += 8
    assert(i + size <= data.length)
    if (type === 'ANIM') repeats = data.readUInt16LE(i+4)
    if (type === 'ANMF') {
      frames++
      duration += data.readUIntLE(i+12, 3)
    }
    i += size + (size % 2)
  }
  assert.equal(frames, animated ? 120 : 0, name)
  if (animated) {
    assert.equal(duration, 6000, name)
    assert.equal(repeats, 0, name)
  }
}
for (const id of ['film', 'enamel']) {
  check('docs/media/workbench-' + id + '.webp', true)
  check('web/assets/previews/' + id + '.webp', true)
  check('web/assets/previews/' + id + '-poster.webp', false)
}
console.log('Both recorded shader cycles and their posters passed.')
