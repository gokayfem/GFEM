'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1820,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.click('#pages [data-page=fluids]')
  await page.waitForSelector('#flStep:enabled')
  // Start playback before the first preview RAF creates the renderer.
  const probe=await page.evaluate(async()=>{
   const proto=WebGL2RenderingContext.prototype,original=proto.getExtension,make=GFEMStage.render
   let draws=0,at=-1
   GFEMStage.render=(...args)=>{
    const engine=make(...args),draw=engine.frame
    engine.frame=(...args)=>{draws++;return draw(...args)}
    return engine
   }
   proto.getExtension=function(name){
    if(name==='EXT_disjoint_timer_query_webgl2'&&at<0)at=draws
    return original.call(this,name)
   }
   document.querySelector('#mediaOpen').click()
   document.querySelector('#msPlay').click()
   for(let i=0;i<20&&at<0;i++)await new Promise(requestAnimationFrame)
   document.querySelector('#msPlay').click()
   proto.getExtension=original
   GFEMStage.render=make
   return at
  })
  assert(probe>=1&&probe<=3,'Timer probe after lazy start: '+probe)
  await page.waitForSelector('#msLive:visible')
  // Smoke test on the actual device before testing deterministic costs.
  await page.click('#msLive')
  await page.waitForFunction(()=>parseInt(document.querySelector('#msRate').textContent)>0)
  await page.click('#msLive')
  await page.click('#gfemBack')
  await page.waitForSelector('#mediaStudio[open]',{state:'hidden'})
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  await page.click('#mediaOpen')
  await page.waitForSelector('#msLive:visible')
  const result=await page.evaluate(async()=>{
   // Feed the real preview loop from a synthetic producer. Explicitly
   // advance the clock during drawImage, separately from idle intervals.
   let clock=performance.now(),cpu=2,gpu=3,push,ext=false,disjoint=false,stuck=false
   let created=0,deleted=0,lastSample=0,reads=0,invalid=0,polls=0,overlap=0
   const el=name=>document.querySelector('#ms'+name)
   const source=GFEMSources.fluids()
   const preview=el('Preview'),ctx=preview.getContext('2d')
   const size=()=>[el('Size').value,el('Aspect').value,el('Fps').value,el('Seconds').value].join('/')
   const settings=size()
   performance.now=()=>clock
   window.startMediaFluid=({onFrame})=>{push=onFrame;return {stop(){}}}
   ctx.drawImage=()=>{clock+=cpu}
   const proto=WebGL2RenderingContext.prototype
   // The synthetic pump advances a virtual clock without yielding to the
   // browser. Model a completed GPU frame between each pair of samples.
   proto.clientWaitSync=function(){return this.ALREADY_SIGNALED}
   if(el('Temporal')?.checked)el('Temporal').click()
   // Drain any real queue retry scheduled when the workspace reopened.
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
   const original=proto.getExtension,getParameter=proto.getParameter
   const mock={TIME_ELAPSED_EXT:35007,GPU_DISJOINT_EXT:36797}
   proto.getExtension=function(name){
    if(name!=='EXT_disjoint_timer_query_webgl2')return original.call(this,name)
    return ext?mock:null
   }
   proto.createQuery=()=>{if(created!==deleted)overlap++;created++;return {}}
   proto.beginQuery=(name,q)=>{q.ms=gpu;lastSample=clock}
   proto.endQuery=()=>{}
   proto.getParameter=function(name){return name===mock.GPU_DISJOINT_EXT?disjoint:getParameter.call(this,name)}
   proto.getQueryParameter=function(q,key){
    if(key===this.QUERY_RESULT_AVAILABLE){polls++;return !stuck&&clock>lastSample}
    if(stuck||disjoint||clock<=lastSample)invalid++
    reads++
    return q.ms*1e6
   }
   proto.deleteQuery=()=>deleted++
   const pump=(n,spacing=26)=>{
    for(let i=0;i<n;i++){clock+=spacing;push(source)}
    return preview.width
   }
   el('Live').click()
   const initial=pump(1),slow=pump(17,300)
   cpu=400
   pump(1)
   cpu=2
   const spike=pump(13)
   cpu=65
   const cpuPressure=pump(36)
   cpu=2
   const cpuRecovered=pump(100)
   el('Live').click()
   ext=true
   el('Live').click()
   disjoint=true;gpu=500
   const ignored=pump(22)
   disjoint=false;gpu=2
   const clean=pump(32)
   gpu=70
   const gpuPressure=pump(44)
   gpu=3
   const gpuRecovered=pump(100)
   stuck=true
   const stalled=pump(38)
   el('Detail').value='Economy'
   const economy=pump(1)
   el('Live').click()
   return {initial,slow,spike,cpuPressure,cpuRecovered,ignored,clean,gpuPressure,gpuRecovered,
    stalled,economy,created,deleted,reads,invalid,polls,overlap,sameSettings:settings===size()}
  })
  console.log(result)
  assert(result.initial>=1099&&result.slow>=result.initial&&result.spike>=result.slow)
  assert(result.cpuPressure<result.spike&&result.cpuRecovered>=result.spike)
  assert(result.ignored>=result.initial&&result.gpuPressure<result.clean&&result.gpuRecovered>=result.clean)
  assert(result.stalled===result.gpuRecovered&&result.economy===800)
  assert(result.reads>1&&result.created===result.deleted&&result.overlap===0&&result.invalid===0)
  assert(result.polls<150&&result.sameSettings)
  assert.deepEqual(errors,[])
  console.log('Adaptive passed slow producer, transient spike, CPU and GPU pressure, recovery and disjoint query cleanup')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
