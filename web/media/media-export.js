;(() => {
 'use strict'
 const text = new TextEncoder()
 const limit = 160 * 1024 * 1024
 function checkSize(bytes) {
  if (bytes > limit) throw new Error('Export exceeds 160 MiB. Reduce the resolution or frame count.')
 }

 // EBML integers are big-endian. Element sizes reserve the all-ones value.
 function uint(value, width = 1) {
  while (value >= 256 ** width) width++
  const bytes = new Uint8Array(width)
  for (let i = width - 1; i >= 0; i--) {
   bytes[i] = value
   value = Math.floor(value / 256)
  }
  return bytes
 }
 function element(id, ...parts) {
  const length = parts.reduce((n, p) => n + (p.size ?? p.byteLength), 0)
  let width = 1
  while (length >= 128 ** width - 1) width++
  return new Blob([uint(id), uint(128 ** width + length, width), ...parts])
 }
 function number(id, n) { return element(id, uint(n)) }
 function string(id, s) { return element(id, text.encode(s)) }
 function webm(canvas, codec, fps, frames) {
  const e = element, n = number, s = string
  const header = e(0x1a45dfa3, n(0x4286,1), n(0x42f7,1), n(0x42f2,4),
   n(0x42f3,8), s(0x4282,'webm'), n(0x4287,2), n(0x4285,2))
  // 100 us ticks fit two seconds of video in a signed 16-bit block offset.
  const duration = new DataView(new ArrayBuffer(8))
  duration.setFloat64(0, frames * 10000 / fps)
  const info = e(0x1549a966, n(0x2ad7b1,100000), e(0x4489,duration),
   s(0x4d80,'GFEM'), s(0x5741,'GFEM'))
  const tracks = e(0x1654ae6b, e(0xae, n(0xd7,1), n(0x73c5,1), n(0x83,1),
   n(0x23e383,Math.round(1e9 / fps)), s(0x86,codec === 'vp8' ? 'V_VP8' : 'V_VP9'),
   e(0xe0,n(0xb0,canvas.width),n(0xba,canvas.height))))
  // Fixed-width seek position keeps offsets relative to Segment data stable.
  const cueID = 0x1c53bb6b
  const seek = offset => e(0x114d9b74,e(0x4dbb,n(0x53ab,cueID),e(0x53ac,uint(offset,4))))
  let offset = seek(0).size + info.size + tracks.size
  const clusters = [], cues = []
  let blocks = [], start = 0, bytes = 0, count = 0
  function closeCluster() {
   if (!blocks.length) return
   const cluster = e(0x1f43b675,n(0xe7,start),...blocks)
   cues.push(e(0xbb,n(0xb3,start),e(0xb7,n(0xf7,1),n(0xf1,offset))))
   offset += cluster.size
   clusters.push(cluster)
   blocks = []
  }
  return {
   write(chunk) {
    const key = chunk.type === 'key'
    if ((!count && !key) || chunk.timestamp !== Math.round(count * 1e6 / fps))
     throw new Error('Video encoder skipped or reordered frames. Try PNG ZIP.')
    const tick = Math.round(count++ * 10000 / fps)
    if (key) {
     closeCluster()
     start = tick
    }
    if (tick - start > 32767) throw new Error('Video encoder omitted a requested key frame.')
    checkSize(bytes += chunk.byteLength + 128)
    const data = new Uint8Array(chunk.byteLength)
    chunk.copyTo(data)
    blocks.push(e(0xa3,uint(0x81),uint(tick - start,2),uint(key ? 128 : 0),data))
   },
   finish() {
    if (count !== frames) throw new Error('Video encoder returned incomplete output. Try PNG ZIP.')
    closeCluster()
    const segment = e(0x18538067,seek(offset),info,tracks,new Blob(clusters),e(cueID,new Blob(cues)))
    return new Blob([header,segment], {type:'video/webm'})
   }
  }
 }

 async function videoWriter(canvas, fps, frames, signal) {
  if (!globalThis.isSecureContext || !globalThis.VideoEncoder?.isConfigSupported || !globalThis.VideoFrame)
   throw new Error('WebM needs WebCodecs in a secure browser context. Try current Chrome or Edge, or choose PNG ZIP.')
  const {width,height} = canvas
  let config
  for (const codec of ['vp8','vp09.00.51.08']) {
   const candidate = {codec,width,height,framerate:fps,hardwareAcceleration:'prefer-software',
    latencyMode:'quality',bitrate:Math.round(Math.min(48000000,Math.max(500000,width * height * fps * .25)))}
   if ((await VideoEncoder.isConfigSupported(candidate)).supported) {
    config = candidate
    break
   }
  }
  if (!config) throw new Error('No supported VP8 or VP9 encoder at these settings. Try PNG ZIP.')
  signal?.throwIfAborted()
  const mux = webm(canvas, config.codec, fps, frames)
  let failure
  function close() {
   signal?.removeEventListener('abort',close)
   if (encoder.state !== 'closed') encoder.close()
  }
  const encoder = new VideoEncoder({
   output(chunk) {
    try { mux.write(chunk) }
    catch (error) { failure = error; close() }
   },
   error(error) { failure ??= new Error('WebM encoding failed. Try PNG ZIP. ' + error.message) }
  })
  signal?.addEventListener('abort',close)
  try { encoder.configure(config) }
  catch (error) { close(); throw error }
  const timestamp = i => Math.round(i * 1e6 / fps)
  // Bound pending raw frames even when the codec buffers frames internally.
  const batch = Math.max(1,Math.min(8,Math.floor(48 * 1024 * 1024 / (width * height * 4))))
  return {
   async write(i) {
    if (failure) throw failure
    const frame = new VideoFrame(canvas,{timestamp:timestamp(i),duration:timestamp(i+1)-timestamp(i)})
    try { encoder.encode(frame,{keyFrame:i % Math.floor(2 * fps) === 0}) }
    finally { frame.close() }
    if ((i+1) % batch === 0 || i+1 === frames) {
     try { await encoder.flush() }
     catch (error) { throw failure || error }
     if (failure) throw failure
    }
   },
   finish:mux.finish, close
  }
 }

 const crcTable = Uint32Array.from({length:256},(_,v) => {
  for (let j=0; j<8; j++) v = (v >>> 1) ^ ((v & 1) ? 0xedb88320 : 0)
  return v
 })
 function zipWriter(canvas) {
  const files = [], directory = []
  let offset = 0, size = 0
  return {
   async write(i) {
    const png = canvas.convertToBlob ? await canvas.convertToBlob({type:'image/png'}) :
     await new Promise(resolve => canvas.toBlob(resolve,'image/png'))
    if (!png || png.type !== 'image/png') throw new Error('Could not capture a PNG frame.')
    const name = text.encode('frame-' + String(i+1).padStart(6,'0') + '.png')
    checkSize(offset + size + 98 + 2 * name.length + png.size)
    const data = new Uint8Array(await png.arrayBuffer())
    let crc = -1
    for (let j=0; j<data.length; j++) crc = (crc >>> 8) ^ crcTable[(crc ^ data[j]) & 255]
    // Stored PNG, fixed DOS date 1980-01-01, no descriptors or extra fields.
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0,0x04034b50,true)
    local.setUint16(4,20,true)
    local.setUint16(12,33,true)
    local.setUint32(14,~crc,true)
    local.setUint32(18,png.size,true)
    local.setUint32(22,png.size,true)
    local.setUint16(26,name.length,true)
    const central = new DataView(new ArrayBuffer(46))
    central.setUint32(0,0x02014b50,true)
    central.setUint16(4,20,true)
    new Uint8Array(central.buffer,6,26).set(new Uint8Array(local.buffer,4))
    central.setUint32(42,offset,true)
    directory.push(new Blob([central,name]))
    files.push(new Blob([local,name,png]))
    offset += 30 + name.length + png.size
    size += 46 + name.length
   },
   finish() {
    const end = new DataView(new ArrayBuffer(22))
    end.setUint32(0,0x06054b50,true)
    end.setUint16(8,files.length,true)
    end.setUint16(10,files.length,true)
    end.setUint32(12,size,true)
    end.setUint32(16,offset,true)
    return new Blob([new Blob(files),new Blob(directory),end],{type:'application/zip'})
   }
  }
 }

 async function encode({canvas,format,fps,frames,draw,progress,signal}) {
  signal?.throwIfAborted()
  if (!['zip','webm'].includes(format)) throw new Error('Choose WebM or PNG ZIP.')
  if (!Number.isInteger(frames) || frames < 1 || frames > 65534) throw new RangeError('Use 1 to 65534 frames.')
  if (!Number.isFinite(fps) || fps < 1 || fps > 120) throw new RangeError('Use 1 to 120 fps.')
  const {width,height} = canvas
  if (!width || !height || Math.max(width,height)>4096 || width*height>3840*2160)
   throw new RangeError('Use a nonempty canvas up to 4096 per side and 8,294,400 pixels.')
  const writer = format === 'zip' ? zipWriter(canvas) : await videoWriter(canvas,fps,frames,signal)
  try {
   for (let i=0; i<frames; i++) {
    signal?.throwIfAborted()
    await draw(i)
    signal?.throwIfAborted()
    if (canvas.width !== width || canvas.height !== height) throw new Error('Canvas size changed during export.')
    await writer.write(i)
    signal?.throwIfAborted()
    progress?.(i+1,frames)
   }
   signal?.throwIfAborted()
   const result = writer.finish()
   checkSize(result.size)
   return result
  } catch (error) {
   signal?.throwIfAborted()
   throw error
  } finally { writer.close?.() }
 }
 globalThis.GFEMMovie = {encode}
})()
