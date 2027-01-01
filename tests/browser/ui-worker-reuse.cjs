'use strict'
const openModel=require('./open-model.cjs')
// Exercise the built Project renderer with real solves and deterministic worker races.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')

async function main(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1580,height:1040}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.setDefaultTimeout(15000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.locator('[data-page=project]').click()
  const pj=id=>page.locator('#pj'+id)
  const click=id=>pj(id).click()
  const status=()=>pj('status').innerText()
  await click('new')
  await openModel(page,'structural','project')
  await page.evaluate(()=>{
   // Hold selected requests before dispatch. Save the original callbacks so even
   // events already queued when terminate() ran can be replayed after a retry.
   const probe=window.probe={workers:[],held:[],timers:new Map(),hold:false}
   window.Worker=class extends Worker{
    constructor(...args){
     super(...args)
     probe.workers.push(this)
     this.addEventListener('message',e=>{probe.last=structuredClone(e.data)})
    }
    postMessage(...args){
     if(!probe.hold)return super.postMessage(...args)
     probe.held.push({message:this.onmessage,error:this.onerror,resume:()=>super.postMessage(...args)})
    }
    terminate(){this.stopped=true;super.terminate()}
   }
   // Only virtualize the two-minute retirement delay, leaving UI timers intact.
   const schedule=window.setTimeout,cancel=window.clearTimeout
   let token=0
   window.setTimeout=(fn,ms,...args)=>{
    if(ms!==120000)return schedule(fn,ms,...args)
    probe.timers.set(--token,()=>fn(...args))
    return token
   }
   window.clearTimeout=id=>{if(!probe.timers.delete(id))cancel(id)}
  })
  const state=async(stopped,timers)=>{
   assert.deepEqual(await page.evaluate(()=>[probe.workers.map(w=>!!w.stopped),probe.timers.size]),[stopped,timers])
   assert.deepEqual(errors,[])
  }
  const computed=async reused=>{
   await pj('cancel').waitFor({state:'hidden'})
   const message=await status()
   assert.match(message,/^Computed/)
   assert.equal(message.includes('Reused linear system'),reused,message)
   assert.ok(await pj('run').isEnabled())
  }
  await click('run')
  await computed(false)
  await state([false],1)
  await click('run')
  await computed(true)
  await state([false],1)

  await page.evaluate(()=>{probe.hold=true})
  await click('run')
  await state([false],0)
  await click('cancel')
  assert.match(await status(),/cancelled/i)
  await state([true],0)
  await click('run')
  await page.evaluate(()=>{
   probe.held[0].message({data:probe.last})
   probe.held[0].message({data:{error:'late result'}})
   probe.held[0].error({message:'late crash'})
  })
  assert.match(await status(),/^Running/)
  assert.ok(await pj('cancel').isVisible())
  await state([true,false],0)
  await page.evaluate(()=>probe.held[1].resume())
  await computed(false)
  await state([true,false],1)

  await click('run')
  await page.evaluate(()=>probe.held[2].error({message:'simulated crash'}))
  assert.match(await status(),/Study failed.*simulated crash/)
  assert.ok(await pj('cancel').isHidden())
  await state([true,true],0)
  await page.evaluate(()=>{probe.hold=false})
  await click('run')
  await computed(false)
  await state([true,true,false],1)
  await page.evaluate(()=>{
   const [id,expire]=probe.timers.entries().next().value
   probe.timers.delete(id)
   expire()
  })
  await state([true,true,true],0)
  await click('run')
  await computed(false)
  await state([true,true,true,false],1)
  console.log('Project worker reuse, cancellation, late events, failure recovery and idle expiry passed')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
