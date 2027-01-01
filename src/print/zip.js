// Small ZIP32 subset for offline 3MF packages. Never resolve paths on disk.
;(() => {
'use strict'
const MAX_FILES = 4096, MAX_ENTRY = 64 * 1024 * 1024, MAX_TOTAL = 128 * 1024 * 1024
const utf8 = () => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0)
  return n
})
function crc32(bytes) {
  let crc = 0xffffffff
  for (const b of bytes) crc = (crc >>> 8) ^ table[(crc ^ b) & 255]
  return (crc ^ 0xffffffff) >>> 0
}
function check(ok, reason = 'malformed archive') {
  if (!ok) throw Error('ZIP: ' + reason)
}
function checkName(path, seen) {
  const name = path.endsWith('/') ? path.slice(0, -1) : path
  check(!/[\\:\x00-\x1f\x7f]/.test(name) &&
    name.split('/').every(s => s && s !== '.' && s !== '..'), 'unsafe path')
  const key = name.normalize('NFC').toLowerCase()
  check(!seen.has(key), 'duplicate path')
  seen.add(key)
}

function pack(entries) {
  const encoder = new TextEncoder(), decoder = utf8()
  const files = [], seen = new Set()
  let offset = 0, centralSize = 0
  for (const path of Object.keys(entries)) {
    const data = entries[path]
    check(files.length < MAX_FILES && path.length <= 1024, 'package limit exceeded')
    checkName(path, seen)
    const name = encoder.encode(path)
    check(name.length <= 1024 && decoder.decode(name) === path, 'invalid name')
    check(data instanceof Uint8Array && data.length <= MAX_ENTRY, 'invalid or oversized entry')
    check(!path.endsWith('/') || !data.length, 'nonempty directory')
    files.push({ name, data, offset })
    offset += 30 + name.length + data.length
    centralSize += 46 + name.length
    check(offset + centralSize + 22 <= MAX_TOTAL, 'package limit exceeded')
  }
  const out = new Uint8Array(offset + centralSize + 22)
  const view = new DataView(out.buffer)
  const u16 = (i, n) => view.setUint16(i, n, true)
  const u32 = (i, n) => view.setUint32(i, n, true)
  let c = offset
  for (const { name, data, offset: p } of files) {
    u32(p, 0x04034b50)
    u16(p + 4, 20)
    u16(p + 6, 0x800) // UTF-8
    u16(p + 12, 33) // 1980-01-01
    u32(p + 14, crc32(data))
    u32(p + 18, data.length)
    u32(p + 22, data.length)
    u16(p + 26, name.length)
    out.set(name, p + 30)
    out.set(data, p + 30 + name.length)
    u32(c, 0x02014b50)
    u16(c + 4, 20)
    out.set(out.subarray(p + 4, p + 30), c + 6)
    u32(c + 42, p)
    out.set(name, c + 46)
    c += 46 + name.length
  }
  u32(c, 0x06054b50)
  u16(c + 8, files.length)
  u16(c + 10, files.length)
  u32(c + 12, centralSize)
  u32(c + 16, offset)
  return out
}

async function inflate(data, size) {
  let stream
  try {
    stream = new DecompressionStream('deflate-raw')
  } catch {
    // Older Node releases lack raw DEFLATE in DecompressionStream.
    check(typeof module !== 'undefined' && module.exports, 'raw DEFLATE unavailable')
    return new Uint8Array(require('node:zlib').inflateRawSync(data, { maxOutputLength: size || 1 }))
  }
  const result = new Uint8Array(size)
  let pos = 0, written = 0
  const source = new ReadableStream({
    pull(controller) {
      if (pos >= data.length) return controller.close()
      controller.enqueue(data.subarray(pos, pos + 4096))
      pos += 4096
    }
  })
  const reader = source.pipeThrough(stream).getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      check(written + value.length <= size, 'inflated size exceeded')
      result.set(value, written)
      written += value.length
    }
  } finally {
    await reader.cancel()
  }
  check(written === size, 'size mismatch')
  return result
}

function directory(bytes) {
  const decoder = utf8()
  if (bytes instanceof ArrayBuffer) bytes = new Uint8Array(bytes)
  check(bytes instanceof Uint8Array && bytes.length <= MAX_TOTAL, 'invalid or oversized archive')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const u16 = i => view.getUint16(i, true)
  const u32 = i => view.getUint32(i, true)
  let end = bytes.length - 22
  const first = Math.max(0, end - 65535)
  while (end >= first && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--
  check(end >= first, 'missing end record')
  const count = u16(end + 10), central = u32(end + 16)
  check(!u32(end + 4) && u16(end + 8) === count && count <= MAX_FILES, 'unsupported disk or entry count')
  check(central + u32(end + 12) === end)
  const files = [], seen = new Set()
  let c = central, total = 0
  // Validate every range and output budget before inflating any entry.
  for (let i = 0; i < count; i++) {
    check(c + 46 <= end && u32(c) === 0x02014b50 && !u16(c + 34))
    const flags = u16(c + 8), method = u16(c + 10), crc = u32(c + 16)
    const packed = u32(c + 20), size = u32(c + 24), n = u16(c + 28), p = u32(c + 42)
    check((method === 0 || method === 8) && !(flags & ~0x80e), 'encrypted or unsupported entry')
    total += size
    check(size <= MAX_ENTRY && total <= MAX_TOTAL, 'uncompressed size limit exceeded')
    check(method === 8 || packed === size, 'stored size mismatch')
    const next = c + 46 + n + u16(c + 30) + u16(c + 32)
    check(next <= end && n <= 1024 && p + 30 <= central && u32(p) === 0x04034b50)
    check(u16(p + 6) === flags && u16(p + 8) === method && u16(p + 26) === n)
    const start = p + 30 + n + u16(p + 28)
    let finish = start + packed
    check(finish <= central)
    const path = decoder.decode(bytes.subarray(c + 46, c + 46 + n))
    checkName(path, seen)
    check(path === decoder.decode(bytes.subarray(p + 30, p + 30 + n)))
    check(!path.endsWith('/') || !size, 'nonempty directory')
    const matches = j => u32(j) === crc && u32(j + 4) === packed && u32(j + 8) === size
    if (flags & 8) {
      check(finish + 12 <= central)
      if (!matches(finish)) {
        check(finish + 16 <= central && u32(finish) === 0x08074b50 && matches(finish + 4))
        finish += 4
      }
      finish += 12
    } else check(matches(p + 14), 'local CRC or size mismatch')
    files.push({ path, p, start, finish, packed, size, method, crc })
    c = next
  }
  check(c === end)
  files.sort((a, b) => a.p - b.p)
  for (let i = 1; i < files.length; i++) check(files[i].p >= files[i - 1].finish, 'overlapping entries')
  return { bytes, files }
}
function store(result, { path, size, crc }, value) {
  check(value.length === size && crc32(value) === crc, 'CRC or size mismatch')
  if (!path.endsWith('/')) result[path] = value
}

async function unpack(archive) {
  const { bytes, files } = directory(archive)
  const result = Object.create(null)
  for (const file of files) {
    const data = bytes.subarray(file.start, file.start + file.packed)
    store(result, file, file.method === 8 ? await inflate(data, file.size) : new Uint8Array(data))
  }
  return result
}
function unpackSync(archive) {
  const { bytes, files } = directory(archive)
  const result = Object.create(null)
  for (const file of files) {
    const data = bytes.subarray(file.start, file.start + file.packed)
    store(result, file, file.method === 8
      ? new Uint8Array(require('node:zlib').inflateRawSync(data, { maxOutputLength: file.size || 1 }))
      : new Uint8Array(data))
  }
  return result
}
globalThis.PrintZip = { pack, unpack }
if (typeof module !== 'undefined' && module.exports) module.exports = { pack, unpack, unpackSync }
})()
