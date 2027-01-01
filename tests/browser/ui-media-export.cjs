'use strict'
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {join} = require('node:path')
const {pathToFileURL} = require('node:url')
const {spawnSync} = require('node:child_process')
const {crc32} = require('node:zlib')

async function run() {
 const channel = process.env.BROWSER_CHANNEL || 'msedge'
 const browser = await chromium.launch({channel:channel === 'edge' ? 'msedge' : channel})
 const tmp = fs.mkdtempSync(join(require('node:os').tmpdir(),'gfem-media-'))
 try {
  const page = await browser.newPage()
  const script = join(__dirname,'../../web/media/media-export.js')
  const html = join(tmp,'index.html')
  fs.writeFileSync(html,'<!doctype html><canvas width="160" height="90"></canvas>')
  await page.goto(pathToFileURL(html).href)
  await page.addScriptTag({path:script})
  const fps = 30000 / 1001, frames = 73
  const result = await page.evaluate(async ({fps,frames}) => {
   const canvas = document.querySelector('canvas')
   const ctx = canvas.getContext('2d',{alpha:false})
   async function draw(i) {
    ctx.fillStyle = i < 60 ? 'red' : 'blue'
    ctx.fillRect(0,0,160,90)
    ctx.fillStyle = 'white'
    ctx.fillRect(i,0,3,8)
   }
   const {encode} = GFEMMovie
   const opts = {canvas,draw,frames,fps,format:'webm'}
   for (const format of ['webm','zip']) {
    const controller = new AbortController()
    let count = 0
    try {
     await encode({...opts,format,signal:controller.signal,progress(n) {
      count = n
      if (n===3) controller.abort()
     }})
     throw new Error('Abort ignored')
    } catch (err) { if (err.name !== 'AbortError' || count !== 3) throw err }
   }
   let drawn = 0, done = 0
   const movie = await encode({...opts,async draw(i) {
    if (i !== drawn++) throw new Error('Draw order')
    await draw(i)
   },progress(n,total) {
    if (++done !== n || total !== frames) throw new Error('Progress order')
   }})
   if (done !== frames || drawn !== frames || movie.type !== 'video/webm') throw new Error('Incomplete movie')
   const video = document.createElement('video')
   const url = URL.createObjectURL(movie)
   await new Promise((resolve,reject) => {
    const timeout = setTimeout(()=>reject(new Error('Seek timeout')),6000)
    video.onerror = () => reject(new Error(video.error.message))
    video.onloadedmetadata = () => { video.currentTime = 65/fps }
    video.onseeked = () => { clearTimeout(timeout); resolve() }
    video.src = url
   })
   ctx.drawImage(video,0,0)
   URL.revokeObjectURL(url)
   if (ctx.getImageData(80,45,1,1).data[2] < 200) throw new Error('Incorrect frame after seek')
   const zip = await encode({...opts,frames:4,format:'zip'})
   if (zip.type !== 'application/zip') throw new Error('Wrong zip type')
   // Simulate a browser with VP9 only, then one without WebCodecs.
   const NativeEncoder = window.VideoEncoder
   window.VideoEncoder = class extends NativeEncoder {
    static isConfigSupported(config) {
     return config.codec === 'vp8' ? {supported:false} : NativeEncoder.isConfigSupported(config)
    }
   }
   if ((await NativeEncoder.isConfigSupported({codec:'vp09.00.51.08',width:160,height:90,hardwareAcceleration:'prefer-software'})).supported)
    await encode({...opts,frames:10})
   window.VideoEncoder = undefined
   try {
    await encode(opts)
    throw new Error('Missing error for unavailable codec')
   } catch (error) { if (!error.message.includes('WebCodecs')) throw error }
   const repeat = await encode({...opts,frames:4,format:'zip'})
   const actual = new Uint8Array(await zip.arrayBuffer())
   const expected = new Uint8Array(await repeat.arrayBuffer())
   if (actual.length !== expected.length || actual.some((v,i)=>v!==expected[i])) throw new Error('ZIP changed')
   return {duration:video.duration, movie:Array.from(new Uint8Array(await movie.arrayBuffer())),
    zip:Array.from(new Uint8Array(await zip.arrayBuffer()))}
  },{fps,frames})
  assert.ok(Math.abs(result.duration - frames/fps) < .001)
  const zip = Buffer.from(result.zip)
  assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50)
  assert.equal(zip.readUInt16LE(zip.length-12),4)
  let pos = zip.readUInt32LE(zip.length-6)
  for(let i=1;i<=4;i++) {
   assert.equal(zip.readUInt32LE(pos),0x02014b50)
   const local = zip.readUInt32LE(pos+42), len = zip.readUInt16LE(pos+28)
   assert.equal(zip.readUInt32LE(local),0x04034b50)
   const name = 'frame-00000'+i+'.png'
   assert.equal(zip.toString('ascii',pos+46,pos+46+len),name)
   assert.equal(zip.toString('ascii',local+30,local+30+len),name)
   const start = local+30+len
   const data = zip.subarray(start,start+zip.readUInt32LE(pos+24))
   assert.equal(data.readUInt32BE(),0x89504e47)
   assert.equal(data.readUInt32BE(16),160)
   assert.equal(data.readUInt32BE(20),90)
   assert.equal(crc32(data),zip.readUInt32LE(pos+16))
   pos += 46 + len
  }
  const file = join(tmp,'video.webm')
  fs.writeFileSync(file,Buffer.from(result.movie))
  const probe = spawnSync('ffprobe',['-v','error','-show_format','-show_streams','-show_frames','-of','json',file],{encoding:'utf8'})
  if (probe.error?.code === 'ENOENT') console.log('ffprobe unavailable, skipping independent decode')
  else {
   assert.equal(probe.status,0,probe.stderr)
   assert.equal(probe.stderr,'')
   const data = JSON.parse(probe.stdout)
   assert.equal(data.frames.length,frames)
   assert.match(data.streams[0].codec_name,/^vp[89]$/)
   assert.equal(data.streams[0].width,160)
   assert.equal(data.streams[0].height,90)
   assert.ok(Math.abs(data.format.duration - frames/fps) < .0001)
   data.frames.forEach((f,i)=>assert.ok(Math.abs(f.pts_time-i/fps)<.000051))
   assert.ok(data.frames.slice(1).some(f=>f.key_frame))
   console.log('ffprobe',data.streams[0].codec_name,data.frames.length,'frames',data.format.duration,'s')
  }
  console.log('Media export, seek, abort and ZIP checks passed')
 } finally {
  await browser.close()
  fs.rmSync(tmp,{recursive:true,force:true})
 }
}
run().catch(error=>{console.error(error);process.exitCode=1})

