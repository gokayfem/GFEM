'use strict'
if(!process.argv[3])throw Error('Use node tests/benchmarks/ui-perf-trace.cjs current.html baseline.html')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {buffer}=require('node:stream/consumers')

// Measure actual CPU work inside the two builders, separately from GPU
// rendering, status updates and export. Hash the full traced RGBA buffer.
function instrument(){
 const record=window.traceStats={normals:[],bvh:[],films:[],scenes:[]}
 function time(obj,key,measurements){
  const fn=obj[key]
  obj[key]=function(...args){
   const start=performance.now(),result=fn.apply(this,args)
   measurements.push(performance.now()-start)
   return result
  }
 }
 time(GFEMStage,'normals',record.normals)
 time(window,'gfemMediaBVH',record.bvh)
 const render=window.gfemTraceFrame
 let lastTree,lastScene
 window.gfemTraceFrame=async function(options){
  const {scene,canvas}=options
  record.scenes.push({reuse:lastTree===scene.tree,distinct:lastScene!==scene})
  lastTree=scene.tree;lastScene=scene
  const result=await render(options)
  const rgba=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
  let hash=0
  for(const word of new Uint32Array(rgba.buffer))hash=Math.imul(hash^word,16777619)
  record.films.push(hash)
  return result
 }
}

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 const page=await browser.newPage({viewport:{width:1220,height:800},acceptDownloads:true})
 const errors=[],rows=[]
 page.on('pageerror',e=>errors.push(e.stack))
 const ms=k=>page.locator('#ms'+k)
 const tab=k=>page.click('#mediaStudio [data-tab='+k+']')
 const stats=()=>page.evaluate(()=>traceStats)
 async function open(){
  await page.click('#mediaOpen')
  await page.waitForSelector('#mediaStudio[open]')
  await ms('Aspect').selectOption('2')
  await ms('Size').selectOption('540')
  await ms('Labels').uncheck()
  await tab('Photo')
  await ms('Samples').selectOption('8')
 }
 async function start(path){
  await page.goto(pathToFileURL(resolve(path)).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  await open()
  await page.evaluate(instrument)
 }
 async function trace(label,hit,save=false,smooth=true){
  const before=await stats()
  async function capture(){
   await ms(save?'TraceExport':'TraceRender').click()
   await ms('Stop').waitFor()
   await ms('Stop').waitFor({state:'hidden',timeout:180000})
   assert.match(await ms('Status').innerText(),/Traced/)
  }
  let png
  if(save){
   const [file]=await Promise.all([page.waitForEvent('download',{timeout:180000}),capture()])
   png=await buffer(await file.createReadStream())
   assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  }else await capture()
  const after=await stats()
  assert.equal(after.bvh.length-before.bvh.length,hit?0:1,label)
  assert.equal(after.normals.length-before.normals.length,!hit&&smooth?1:0,label)
  assert.deepEqual(after.scenes.at(-1),{reuse:hit,distinct:true},label)
  const bvh=hit?0:after.bvh.at(-1),normals=hit||!smooth?0:after.normals.at(-1)
  rows.push({label,hit,normalsMs:+normals.toFixed(2),bvhMs:+bvh.toFixed(2),totalCpuMs:+(bvh+normals).toFixed(2)})
  return {hash:after.films.at(-1),png}
 }
 try{
  await start(process.argv[3])
  const original=await trace('original preview',false)
  const originalSave=await trace('original export',false,true)
  assert.equal(original.hash,originalSave.hash)
  await start(process.argv[2]||resolve(__dirname,'../../dist/GFEM.html'))
  assert.deepEqual(await trace('cold preview',false),original)
  assert.deepEqual(await trace('repeat preview',true),original)
  const saved=await trace('same PNG',true,true)
  assert.equal(saved.hash,originalSave.hash)
  assert.ok(saved.png.equals(originalSave.png),'PNG bytes changed from original')
  await tab('Motion')
  await ms('Influence').check()
  await ms('LoadFactor').fill('160')
  await tab('Photo')
  const load=await trace('load 160%',false)
  assert.notEqual(load.hash,original.hash)
  await tab('Motion')
  await ms('Shape').fill('50')
  await tab('Photo')
  const shape=await trace('shape 50%',false)
  assert.notEqual(shape.hash,load.hash)
  await tab('Motion')
  await ms('Shape').fill('100')
  await tab('Photo')
  assert.deepEqual(await trace('evicted load',false),load)
  await tab('Look')
  await ms('Light').fill('90')
  await tab('Photo')
  assert.notEqual((await trace('light change',true)).hash,load.hash)
  await tab('Look')
  await ms('Smooth').uncheck()
  await tab('Photo')
  await trace('flat normals',false,false,false)
  await page.click('#gfemBack')
  await open()
  assert.deepEqual(await trace('reopen',false),original)
  await tab('Study')
  await ms('Topology').click()
  await ms('Stop').waitFor()
  await ms('Stop').waitFor({state:'hidden'})
  await tab('Photo')
  await ms('Samples').selectOption('8')
  await ms('Size').selectOption('540')
  await ms('Aspect').selectOption('2')
  const optimized=await trace('new source',false)
  await ms('Seek').fill('0')
  assert.notEqual((await trace('first iteration',false)).hash,optimized.hash)
  assert.deepEqual(errors,[])
  console.log('Cache hits',rows.filter(r=>r.hit).length,'of',rows.length-2,'captures, original PNG identical',saved.png.length,'bytes')
 }finally{
  console.table(rows)
  await browser.close()
 }
}
run().catch(error=>{console.error(error);process.exitCode=1})
