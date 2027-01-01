'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')

// Read the central crop only. Labels, timers and legend changes alone cannot
// satisfy the preview checks. Keep just a checksum per distinct sampled frame.
function installProbe(){
 const canvas=document.querySelector('#msPreview')
 const sample=document.createElement('canvas')
 sample.width=160;sample.height=90
 const ctx=sample.getContext('2d',{willReadFrequently:true})
 function pixels(){
  const {width:w,height:h}=canvas
  ctx.clearRect(0,0,160,90)
  ctx.drawImage(canvas,w*.15,h*.16,w*.70,h*.68,0,0,160,90)
  const rgba=ctx.getImageData(0,0,160,90).data
  let hash=0
  for(const word of new Uint32Array(rgba.buffer))hash=Math.imul(hash^word,16777619)
  return hash
 }
 let request
 window.liveProbe={
  pixels,changes:[],
  start(){
   this.changes=[]
   const poll=()=>{
    const hash=pixels()
    if(this.changes.at(-1)?.hash!==hash)this.changes.push({hash,at:performance.now()})
    request=requestAnimationFrame(poll)
   }
   poll()
  },
  finish(){
   cancelAnimationFrame(request)
   return this.changes
  }
 }
}

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 const page=await browser.newPage({viewport:{width:1280,height:800}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.stack))
 page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 const ms=k=>page.locator('#ms'+k)
 const tab=k=>page.click('#mediaStudio [data-tab='+k+']')
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 async function open(){
  await page.click('#mediaOpen')
  await page.waitForSelector('#mediaStudio[open]')
  await page.evaluate(installProbe)
  await settle()
 }
 async function close(){
  await page.click('#gfemBack')
  await page.waitForSelector('#mediaStudio[open]',{state:'hidden'})
 }
 async function pixels(){
  await settle()
  return page.evaluate(()=>liveProbe.pixels())
 }
 async function stats(name,minimum=4){
  const changes=await page.evaluate(()=>liveProbe.finish())
  const unique=new Set(changes.map(c=>c.hash)).size
  assert.ok(unique>=minimum,name+' produced only '+unique+' distinct preview samples')
  const span=changes.at(-1).at-changes[0].at
  console.log(name,unique,'distinct central crops in',Math.round(span),'ms,',
   ((changes.length-1)*1000/span).toFixed(1),'observed updates/s including readback')
 }
 try{
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  const rotor=()=>page.evaluate(()=>{
   const src=GFEMSources.project()
   return [src.title,src.factor,src.hi,src.liveLoad,localStorage.getItem('gfem-rotor-demo-v1')]
  })
  const before=await rotor()
  assert.equal(before[3],true)
  await open()
  assert.ok(await ms('Live').isHidden())
  await ms('Labels').uncheck()
  await tab('Motion')
  await ms('Camera').selectOption('0')
  await ms('Influence').check()
  const slider=ms('LoadFactor')
  assert.equal(await slider.getAttribute('min'),'0')
  assert.equal(await slider.getAttribute('max'),'200')
  const loadView=async scale=>{
   await slider.fill(String(scale))
   return pixels()
  }
  const unit=await loadView(100),zero=await loadView(0),twice=await loadView(200)
  assert.equal(new Set([unit,zero,twice]).size,3,'Load changes should affect the projected rotor')
  assert.equal(await loadView(100),unit)
  await ms('RampLoad').check()
  await ms('Seek').fill('0')
  assert.equal(await pixels(),zero,'Load cycle should start unloaded')
  await ms('Seek').fill('5000')
  assert.equal(await pixels(),unit,'Load cycle should peak halfway through')
  await ms('RampLoad').uncheck()
  // A matte pass isolates displacement from the load-driven palette.
  await tab('Look')
  await ms('Debug').selectOption('4')
  await tab('Motion')
  assert.notEqual(await loadView(0),await loadView(200),'Rotor silhouette should deform')
  await ms('Influence').uncheck()

  // Delay the first preview until every worker increment arrives. A solver
  // that waits for rendering would deadlock here. Compare every retained
  // field against the original single-threaded solver, including interim OC
  // updates rather than just the final compliance.
  const topology=await page.evaluate(async()=>{
   const reference=await makeGFEMTopology(.38,null,null,null,-30)
   const shown=[],messages=[]
   let release
   const blocked=new Promise(resolve=>{release=resolve})
   const replay=await runMediaTopology(.38,msg=>{
    messages.push(msg)
    if(messages.length===49)release()
   },AbortSignal.timeout(30000),async source=>{
    shown.push(source.frame)
    if(source.frame===0)await blocked
    if(source.frames!==source.frame+1||source.history.length!==source.frames)
     throw Error('Preview history changed during presentation')
   },-30)
   for(let i=0;i<reference.frames;i++){
    const a=reference.history[i],b=replay.history[i]
    if(a.compliance!==b.compliance||a.volume!==b.volume||a.density.length!==b.density.length||
       a.density.some((v,k)=>v!==b.density[k]))throw Error('Worker changed trajectory at '+i)
   }
   const stop=new AbortController()
   let cancelled=false
   try{await runMediaTopology(.38,null,stop.signal,()=>stop.abort(),-30)}
   catch(error){if(error.name!=='AbortError')throw error;cancelled=true}
   return {shown,retained:replay.frames,increments:new Set(messages).size,cancelled}
  })
  assert.deepEqual(topology,{shown:[0,48],retained:49,increments:49,cancelled:true})
  console.log('Blocked preview presented',topology.shown,'retained all',topology.retained,'identical iterations')
  await tab('Study')
  await ms('Budget').fill('38')
  await ms('Angle').fill('-30')
  await page.evaluate(()=>liveProbe.start())
  await ms('Topology').click()
  await ms('Stop').waitFor()
  await ms('Stop').waitFor({state:'hidden',timeout:60000})
  await stats('Topology',2)
  assert.match(await ms('Subject').innerText(),/38%.*-30°/)
  assert.match(await ms('Status').innerText(),/49 samples/)
  await tab('Motion')
  assert.ok(await ms('Influence').isHidden())
  const final=await pixels()
  await ms('Seek').fill('0')
  assert.notEqual(await pixels(),final)
  await close()
  assert.deepEqual(await rotor(),before)

  await page.click('#pages [data-page=fluids]')
  await page.waitForSelector('#flStep:enabled')
  const fluid=()=>page.evaluate(()=>{
   const source=GFEMSources.fluids(),frame=source.get()
   return [source.frames,frame.time,frame.points.length,source.lo,source.hi]
  })
  const initial=await fluid()
  await open()
  await ms('Labels').uncheck()
  await tab('Motion')
  assert.ok(await ms('Influence').isHidden())
  await ms('Camera').selectOption('0')
  await settle()
  await page.evaluate(()=>liveProbe.start())
  await ms('Live').click()
  await page.waitForFunction(()=>liveProbe.changes.length>=20)
  assert.ok(await ms('Seek').isDisabled())
  assert.match(await ms('Status').innerText(),/Live SPH/)
  await ms('Live').click()
  await stats('Particle Fluids')
  assert.ok(await ms('Seek').isEnabled())
  assert.match(await ms('Status').innerText(),/Recent live samples/)
  const stopped=await pixels()
  for(let i=0;i<3;i++)assert.equal(await pixels(),stopped,'Fluid animation continued after stop')
  await ms('Seek').fill('0')
  assert.notEqual(await pixels(),stopped,'Captured fluid states should be replayable')
  await ms('Seek').fill('10000')
  assert.equal(await pixels(),stopped)
  await close()
  assert.deepEqual(await fluid(),initial)
  assert.deepEqual(errors,[])
  console.log('Live load, topology, fluid preview and source isolation passed')
 }catch(error){
  console.error(errors,await ms('Status').textContent({timeout:1000}).catch(()=>'No Media dialog'))
  throw error
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
