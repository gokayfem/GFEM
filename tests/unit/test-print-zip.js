'use strict'
const assert = require('node:assert/strict')
const { pack, unpack } = require('../../src/print/zip')
const bytes = s => new TextEncoder().encode(s)

// Known raw DEFLATE payload and CRC32 for "hello".
function compressed(size = 5) {
  const zip = pack({ x: Uint8Array.of(0xcb, 0x48, 0xcd, 0xc9, 0xc9, 0x07, 0) })
  const view = new DataView(zip.buffer)
  const central = 31 + 7
  for (const p of [0, central + 2]) {
    view.setUint16(p + 8, 8, true)
    view.setUint32(p + 14, 0x3610a686, true)
    view.setUint32(p + 22, size, true)
  }
  return zip
}

async function test() {
  const entries = { '3D/ç.model': bytes('<model/>'), '_rels/.rels': bytes(''), '[Content_Types].xml': bytes('xml') }
  const zip = pack(entries)
  const padded = Buffer.concat([Buffer.alloc(3), zip])
  assert.deepEqual({ ...await unpack(padded.subarray(3)) }, entries)
  assert.deepEqual((await unpack(compressed())).x, bytes('hello'))
  await assert.rejects(unpack(compressed(2)), /size/)
  await assert.rejects(unpack(compressed(0xffffffff)), /limit/)
  await assert.rejects(unpack(zip.subarray(0, -1)), /end record/)
  const damaged = pack({ x: bytes('a') })
  damaged[31] ^= 1
  await assert.rejects(unpack(damaged), /CRC/)
  for (const path of ['../x', '/x', 'C:/x', 'a//b', 'a\\b', 'a/./b', 'a\0b']) {
    assert.throws(() => pack({ [path]: bytes('') }), /unsafe/)
  }
  const traversal = pack({ 'ab/x': bytes('') })
  traversal.set(bytes('..'), 30)
  traversal.set(bytes('..'), 34 + 46)
  await assert.rejects(unpack(traversal), /unsafe/)
  assert.throws(() => pack({ a: bytes(''), A: bytes('') }), /duplicate/)
}
test().catch(error => { console.error(error); process.exitCode = 1 })
