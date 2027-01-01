'use strict'
// Inspect the animation container without decoding or rendering any frames.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const read = name => fs.readFileSync(path.resolve(__dirname, '../..', name))

function checkCycle(name, minWidth, expectedFrames = 150, duration = 600, fixedDelay = 4) {
  const data = read(name)
  let pos = 0
  function take(count) {
    const start = pos
    pos += count
    assert(pos <= data.length, name + ' truncated')
    return start
  }
  const byte = () => data[take(1)]
  const word = () => data.readUInt16LE(take(2))
  const text = n => data.toString('latin1', take(n), pos)
  function palette(flags) {
    if (flags & 0x80) take(3 * (2 << (flags & 7)))
  }
  function subBlocks() {
    let length = 0
    for (let n = byte(); n; n = byte()) {
      take(n)
      length += n
    }
    return length
  }
  assert.equal(text(6), 'GIF89a', name)
  const width = word(), height = word(), screen = byte()
  assert(width >= minWidth && height > 0, name + ' canvas')
  take(2) // background index and pixel aspect ratio
  palette(screen)

  let frames = 0, elapsed = 0, delay, repeats
  for (let tag = byte(); tag !== 0x3b; tag = byte()) {
    if (tag === 0x21) {
      const label = byte()
      if (label === 0xf9) {
        assert.equal(delay, undefined, name + ' duplicate frame control')
        assert.equal(byte(), 4, name)
        assert.equal(byte() & 2, 0, name + ' waits for user input')
        delay = word()
        take(1)
        assert.equal(byte(), 0, name)
      } else if (label === 0xff) {
        assert.equal(byte(), 11, name)
        const app = text(11)
        if (app === 'NETSCAPE2.0' || app === 'ANIMEXTS1.0') {
          assert.equal(repeats, undefined, name + ' duplicate loop control')
          assert.equal(byte(), 3, name)
          assert.equal(byte(), 1, name)
          repeats = word()
        }
        subBlocks()
      } else {
        assert.notEqual(label, 0x01, name + ' unexpected text frame')
        subBlocks()
      }
      continue
    }
    assert.equal(tag, 0x2c, name + ' image descriptor')
    const x = word(), y = word(), w = word(), h = word(), flags = byte()
    assert(w && h && x + w <= width && y + h <= height, name + ' frame bounds')
    assert((flags | screen) & 0x80, name + ' missing palette')
    palette(flags)
    const codeSize = byte()
    assert(codeSize >= 2 && codeSize <= 8, name)
    assert(subBlocks() > 0, name + ' empty image')
    assert(delay > 0, name + ' missing delay')
    if (fixedDelay) assert.equal(delay, fixedDelay, name + ' frame ' + frames + ' delay (centiseconds)')
    elapsed += delay
    delay = undefined
    frames++
  }
  assert.equal(pos, data.length, name + ' data after trailer')
  assert.equal(delay, undefined, name + ' missing final frame')
  assert.equal(frames, expectedFrames, name + ' frame count')
  assert.equal(elapsed, duration, name + ' duration in centiseconds')
  assert.equal(repeats, 0, name + ' expected infinite loop')
}

function checkWebP(name, minWidth, expectedFrames = 150, duration = 6000, step = 40) {
  const data = read(name)
  assert.equal(data.toString('latin1', 0, 4), 'RIFF', name)
  assert.equal(data.readUInt32LE(4) + 8, data.length, name + ' container size')
  assert.equal(data.toString('latin1', 8, 16), 'WEBPVP8X', name)
  assert(data[20] & 2, name + ' is not animated')
  const width = data.readUIntLE(24, 3) + 1, height = data.readUIntLE(27, 3) + 1
  assert(width >= minWidth && height > 1, name + ' canvas')
  let frames = 0, elapsed = 0, repeats
  for (let i = 12; i < data.length;) {
    const tag = data.toString('latin1', i, i + 4), size = data.readUInt32LE(i + 4), body = i + 8
    assert(body + size <= data.length, name + ' truncated chunk')
    if (tag === 'ANIM') repeats = data.readUInt16LE(body + 4)
    if (tag === 'ANMF') {
      assert(size > 16, name + ' empty frame')
      const at = offset => data.readUIntLE(body + offset, 3)
      assert(2 * at(0) + at(6) < width && 2 * at(3) + at(9) < height, name + ' frame bounds')
      const delay = at(12)
      // The encoder may merge identical neighbours.
      assert(delay > 0 && delay % step === 0, name + ' frame ' + frames + ' delay (milliseconds)')
      elapsed += delay
      frames++
    }
    i = body + size + (size & 1)
  }
  assert(frames >= expectedFrames * 0.9 && frames <= expectedFrames, name + ' frame count ' + frames)
  assert.equal(elapsed, duration, name + ' duration in milliseconds')
  assert.equal(repeats, 0, name + ' expected infinite loop')
}

function checkPoster(name) {
  const data = read(name)
  assert.equal(data.toString('hex', 0, 8), '89504e470d0a1a0a', name)
  let payload = 0
  for (let i = 8; i < data.length;) {
    const size = data.readUInt32BE(i)
    const tag = data.toString('latin1', i + 4, i + 8)
    const end = i + 12 + size
    assert(end <= data.length, name + ' truncated chunk')
    if (i === 8) {
      assert.equal(tag, 'IHDR', name)
      assert.equal(size, 13, name)
      assert(data.readUInt32BE(i + 8) && data.readUInt32BE(i + 12), name + ' dimensions')
    } else assert.notEqual(tag, 'IHDR', name)
    assert.notEqual(tag, 'acTL', name + ' animated poster')
    if (tag === 'IDAT') payload += size
    if (tag === 'IEND') {
      assert.equal(size, 0, name)
      assert.equal(end, data.length, name)
      assert(payload > 0, name + ' missing pixels')
      return
    }
    i = end
  }
  assert.fail(name + ' missing IEND')
}

for (const id of ['film', 'enamel']) {
  checkCycle('docs/media/workbench-' + id + '.gif', 1440)
  checkWebP('web/assets/previews/' + id + '.webp', 1200)
  checkPoster('web/assets/previews/' + id + '-poster.png')
}
checkCycle('docs/media/workbench-stress.gif', 1440)
checkCycle('docs/media/omp-rotor.gif', 1120, 53, 1860, null)
const readme = read('README.md').toString('utf8')
assert.match(readme.split('![')[1], /workbench-stress\.gif.*#stress/)
assert.match(readme, /omp-rotor\.gif.*ASSISTANT\.md#recreate-the-rotor-study/)
console.log('The README stress orbit, shader cycles and posters passed.')
