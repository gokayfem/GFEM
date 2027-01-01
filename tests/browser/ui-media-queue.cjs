'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {readFileSync}=require('node:fs')

// Keep real renders, sync objects and downloads. Only override the reported
// fence status, so a fast GPU can exercise arbitrarily long backpressure.
function installProbe(){
 const gl=WebGL2RenderingContext.prototype
 const {fenceSync,deleteSync,clientWaitSync,waitSync,finish}=gl
 const active=new Set()
 const q=window.probe={mode:'normal',made:0,draws:0,polls:0,failed:0,errors:[]}
 gl.fenceSync=function(...args){
  const sync=fenceSync.apply(this,args)
  if(active.size)q.errors.push('Multiple outstanding fences')
  if(sync){active.add(sync);q.made++}
  return sync
 }
 gl.deleteSync=function(sync){
  if(!active.delete(sync))q.errors.push('Unexpected fence deletion')
  return deleteSync.call(this,sync)
 }
 gl.clientWaitSync=function(sync,flags,timeout){
  if(flags!==0||timeout!==0||!active.has(sync))q.errors.push('Invalid fence poll')
  q.polls++
  if(q.mode==='held')return this.TIMEOUT_EXPIRED
  if(q.mode==='fail'){q.failed++;return this.WAIT_FAILED}
  return clientWaitSync.call(this,sync,flags,timeout)
 }
 for(const [name,fn] of Object.entries({waitSync,finish})){
  gl[name]=function(...args){q.errors.push(name);return fn.apply(this,args)}
 }
 const ctx=CanvasRenderingContext2D.prototype,draw=ctx.drawImage

 ctx.drawImage=function(...args){if(this.canvas.id==='msPreview')q.draws++;return draw.apply(this,args)}
 q.snapshot=()=>{
  const canvas=document.querySelector('#msPreview')
  const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height)
  let hash=0
  for(const v of new Uint32Array(pixels.data.buffer))hash=Math.imul(hash^v,16777619)
  return {hash,draws:q.draws,made:q.made,active:active.size,clock:document.querySelector('#msClock').textContent}
 }
}

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  await page.evaluate(installProbe)
  await page.click('#mediaOpen')
  await page.selectOption('#msSize','540')
  await page.selectOption('#msDetail','Economy')
  await page.uncheck('#msLabels')
  const seek=value=>page.fill('#msSeek',String(value))
  const sample=()=>page.evaluate(()=>probe.snapshot())
  const mode=value=>page.evaluate(v=>{probe.mode=v;probe.polls=0},value)
  const polls=n=>page.waitForFunction(k=>probe.polls>=k,n)
  const clock=time=>page.waitForFunction(t=>document.querySelector('#msClock').textContent===t,time)
  const png=async()=>{
   const [file]=await Promise.all([page.waitForEvent('download'),page.click('#msSave')])
   const bytes=readFileSync(await file.path())
   assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[960,540])
   return bytes
  }

  await seek(7500)
  await clock('4.50 s')
  const target=await sample(),reference=await png()
  await seek(1000)
  await clock('0.60 s')
  // Let any queued redraw of the same pose finish before counting draws.
  await page.evaluate(async()=>{
   for(let last=-1;last!==probe.draws;){
    last=probe.draws
    for(let i=0;i<8;i++)await new Promise(requestAnimationFrame)
   }
  })
  const initial=await sample()
  assert.notEqual(initial.hash,target.hash)
  assert.equal(initial.active,1)
  await mode('held')
  await seek(2000)
  await polls(3)
  await seek(4300)
  await seek(7500)
  await polls(8)
  assert.deepEqual(await sample(),initial,'Preview rendered through a timed-out fence')
  assert.ok(reference.equals(await png()),'Pending seek changed the exact exported PNG')
  assert.deepEqual(await sample(),initial,'Export flushed the pending preview')
  await mode('normal')
  await clock('4.50 s')
  assert.deepEqual(await sample(),{...initial,hash:target.hash,clock:target.clock,
   made:initial.made+1,draws:initial.draws+1},'Expected just the latest requested pose')

  await mode('held')
  await page.click('#msPlay')
  await polls(10)
  await page.click('#msPlay')
  assert.match(await page.textContent('#msPlay'),/Play/)
  const paused=await sample()
  assert.equal(paused.draws,initial.draws+1)
  await mode('held')
  await polls(4)
  assert.deepEqual(await sample(),paused)
  await mode('fail')
  await page.waitForFunction(n=>probe.draws>n,paused.draws)
  await mode('normal')
  const recovered=await sample()
  assert.equal(await page.evaluate(()=>probe.failed),1)
  assert.notEqual(recovered.hash,paused.hash,'Paused pose was lost')
  await page.evaluate(async()=>{for(let i=0;i<8;i++)await new Promise(requestAnimationFrame)})
  assert.deepEqual(await sample(),recovered,'Playback continued after pause')

  await mode('held')
  await seek(1000)
  await polls(3)
  await page.click('#gfemBack')
  await page.waitForFunction(()=>probe.snapshot().active===0)
  assert.deepEqual(await page.evaluate(()=>probe.errors),[])
  assert.deepEqual(errors,[])
  console.log('Preview coalescing, zero-timeout polls, exact pending PNG, play/pause, WAIT_FAILED and cleanup passed')
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})

