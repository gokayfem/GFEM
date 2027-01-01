'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {text}=require('node:stream/consumers')
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const missing=await page.evaluate(()=>new Promise((resolve,reject)=>{
   startMediaFluid({onFrame:()=>reject(Error('Unexpected sample')),onError:e=>resolve(e.message)})
  }))
  assert.match(missing,/valid case/)
  const ready=()=>page.waitForSelector('#flStep:enabled')
  async function save(){
   const [file]=await Promise.all([page.waitForEvent('download'),page.click('#flSave')])
   return text(await file.createReadStream())
  }
  await page.click('#pages [data-page=fluids]')
  await ready()
  // Stall the first engineering preview before the UI can send its
  // ACK. The worker should reach the end independently, with no preview queue.
  await page.fill('#flEnd','0.25')
  const run=async()=>{
   await page.click('#flRun')
   await page.waitForFunction(()=>document.querySelector('#flStatus').textContent==='End time reached')
   return save()
  }
  const normal=await run()
  await page.click('#flReset')
  await ready()
  const timing=await page.evaluate(()=>new Promise((resolve,reject)=>{
   const send=Worker.prototype.postMessage
   const timer=setTimeout(()=>reject(Error('Engineering run timed out')),15000)
   const now=()=>performance.timeOrigin+performance.now()
   let blockedAt,unblockedAt,previews=0
   Worker.prototype.postMessage=function(data,...rest){
    if(data.target!==undefined){
     const observe=({data})=>{
      if(data.more)previews++
      if(data.finished){
       Worker.prototype.postMessage=send
       this.removeEventListener('message',observe)
       clearTimeout(timer)
       resolve({steps:data.state.steps,time:data.state.time,previews,
        blockedMs:Math.round(unblockedAt-blockedAt),solvedAtMs:Math.round(data.completedAt-blockedAt)})
      }
     }
     this.addEventListener('message',observe)
    }else if(data.ack!==undefined&&!blockedAt){
     blockedAt=now()
     while(now()-blockedAt<650){}
     unblockedAt=now()
    }
    return send.call(this,data,...rest)
   }
   document.querySelector('#flRun').click()
  }))
  console.log('Engineering Run',timing)
  assert.equal(timing.previews,1)
  assert.equal(timing.time,.25)
  assert(timing.solvedAtMs>0&&timing.solvedAtMs<timing.blockedMs,JSON.stringify(timing))
  assert.equal((await save())===normal,true,'Render stall changed the final engineering case')
  await page.click('#flReset')
  await ready()
  for(const [scheme,key] of [['WCSPH','pressure'],['PBF','density'],['DFSPH','speed']]){
   await page.selectOption('#flScheme',scheme)
   await ready()
   await page.selectOption('#flField',key)
   await page.click('#flStep')
   await ready()
   const before=await save()
   const result=await page.evaluate(async saved=>{
    const live=[],frame=()=>new Promise(requestAnimationFrame)
    let receiving=false,overlap=false,blockedAt,unblockedAt
    const check=(ok,label)=>{if(!ok)throw Error(label)}
    // Observe the real worker protocol. Compare timestamps using a common
    // time origin, so a burst of numerical catch-up after the stall cannot pass.
    const messages=[]
    let outstanding=false
    const send=Worker.prototype.postMessage
    Worker.prototype.postMessage=function(data,...rest){
     if(data.initial)this.addEventListener('message',({data})=>{
      if(!data.state)return
      if(outstanding)overlap=true
      outstanding=true
      messages.push({tick:data.tick,at:data.completedAt,prior:data.previousAt,steps:data.state.steps})
     })
     if('ack' in data){
      check(outstanding&&data.ack===messages.at(-1).tick,'Invalid acknowledgment')
      outstanding=false
     }
     return send.call(this,data,...rest)
    }
    try{await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('Live solver timed out.')),15000)
     const session=startMediaFluid({
      async onFrame(source){
       if(receiving)overlap=true
       receiving=true
       if(!live.length){
        blockedAt=performance.timeOrigin+performance.now()
        while(performance.timeOrigin+performance.now()-blockedAt<400){}
        unblockedAt=performance.timeOrigin+performance.now()
       }else await frame()
       live.push(source)
       receiving=false
       if(live.length===5){
        session.stop();session.stop()
        clearTimeout(timer);resolve()
       }
      },onError:reject
     })
    })}finally{Worker.prototype.postMessage=send}
    await frame();await frame()
    const original=GFEMSources.fluids()
    const initial=original.get(original.frame),a=live[0].get(0),last=live.at(-1).get(0)
    check(messages.length===5,'Unexpected snapshot outside consumer demand')
    const after=messages[1]
    const during=[after.at,after.prior].find(t=>t>blockedAt+30&&t<=unblockedAt)
    check(after.tick>=3&&during!==undefined,'No solver progress during main-thread block: '+JSON.stringify(messages))
    const xyz=i=>i%8<3
    check(!overlap&&live.length===5,'Frame callbacks overlapped or continued after stop')
    check(a.time===initial.time&&a.points.every((x,i)=>!xyz(i)||x===initial.points[i]),'Wrong start state')
    check(last.points.some((x,i)=>xyz(i)&&x!==a.points[i]),'Static particle positions')
    for(const [i,src] of live.entries()){
     const sample=src.get(0)
     check(src.frames===1&&src.frame===0&&src.field===original.field&&src.unit===original.unit,'Wrong frame metadata')
     check(JSON.stringify(src.bounds)===JSON.stringify(saved.box),'Changed tank bounds')
     check(sample.points.length===saved.fluid*8&&sample.points.every(Number.isFinite),'Invalid particle buffer')
     check(sample.points.every((x,j)=>j%8!==6||x>=0&&x<=1),'Invalid scalar')
     if(i){
      check(parseFloat(sample.time)>parseFloat(live[i-1].get(0).time),'Solver time stalled')
      check(src.lo<=live[i-1].lo&&src.hi>=live[i-1].hi,'Legend shrank')
     }
    }
    // Reproduce every solver substep, including intervals that never
    // reached the main thread. Rebuild every published field independently.
    const ref=sphRun(saved)
    let tick=0
    try{
     for(const [i,src] of live.entries()){
      const msg=messages[i],b=src.get(0)
      check(msg.tick>=tick&&msg.tick<300,'Unexpected sample index')
      while(tick<msg.tick){
       const target=saved.time+(++tick)/60
       while(ref.time<target)ref.step(target-ref.time)
      }
      const expected=ref.snapshot()
      check(expected.steps===msg.steps&&expected.time.toFixed(6)+' s'===b.time,'Unexpected solver step count or timestamp')
      check(b.points.every((x,i)=>!xyz(i)||x===Math.fround(expected.x[Math.floor(i/8)*3+i%8])),'Live positions differ from solver')
      for(let j=0;j<saved.fluid;j++){
       const v=src.field==='Pressure'?expected.pressure[j]:src.field==='Density'?expected.rho[j]:
        Math.hypot(expected.v[3*j],expected.v[3*j+1],expected.v[3*j+2])
       check(b.points[8*j+6]===Math.fround((v-src.lo)/(src.hi-src.lo||1)),'Live scalar differs from solver')
      }
     }
    }finally{ref.close()}
    return {blockedMs:Math.round(unblockedAt-blockedAt),firstTickAfterBlock:after.tick,solverSteps:after.steps,
     confirmedWhileBlockedMs:Math.round(during-blockedAt),skippedPreviews:messages.at(-1).tick-live.length+1}
   },JSON.parse(before))
   assert.equal(await save(),before)
   console.log(scheme,key,result)
  }
  // Reset replaces the active worker session. Old queued slices and
  // acknowledgments cannot advance or repopulate the replacement case.
  await page.click('#flReset')
  await ready()
  const reset=await save()
  await page.fill('#flEnd','10')
  await page.click('#flRun')
  await page.waitForFunction(()=>parseFloat(document.querySelector('#flTime').textContent)>0)
  await page.click('#flReset')
  await ready()
  assert.equal((await save())===reset,true,'Stale worker response after reset')
  assert.deepEqual(errors,[])
  console.log('Live fluid restart, independent solver agreement, bounds, throttling, stop and source isolation passed')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
