// node tests/benchmarks/bench-ui-flow.cjs <baseline-directory-or-html> [pairs]
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')

const pairs=Number(process.argv[3]||6)
if(!process.argv[2])throw Error('Supply a baseline GFEM checkout to compare.')
const baseline=path.resolve(process.argv[2])
const sourcePath=require('./source-path')
const files={
 baseline:/\.html$/i.test(baseline)?baseline:sourcePath(baseline,'dist/GFEM.html'),
 current:path.join(__dirname,'../../dist/GFEM.html')
}
const viewport={width:1500,height:1020}

// Register before the rotor's load handler. Record in the document clock so
// Playwright round trips and polling don't contribute to the measurements.
function instrument(){
 document.addEventListener('DOMContentLoaded',()=>{
  const status=document.querySelector('#pjstatus')
  const panel=document.querySelector('#pjpanel')
  const run=document.querySelector('#pjrun')
  function measure(rerun){
   return new Promise((resolve,reject)=>{
    const observer=new MutationObserver(()=>{
     if(!/^(Computed|Study failed)/.test(status.textContent))return
     observer.disconnect()
     clearTimeout(timeout)
     const visible=panel.getBoundingClientRect().height>0
     const ms=performance.now()-start
     if(!visible||!status.textContent.startsWith('Computed'))return reject(Error(status.textContent))
     resolve(ms)
    })
    observer.observe(status,{childList:true,characterData:true,subtree:true})
    const timeout=setTimeout(()=>reject(Error('Rotor timed out: '+status.textContent)),45000)
    const start=rerun?performance.now():0
    if(rerun){
     run.click()
     if(!status.textContent.startsWith('Running'))reject(Error('Rerun did not start'))
    }
   })
  }
  window.rotorFirst=measure(false)
  window.rotorRerun=()=>measure(true)
  window.rotorTab=id=>{
   const button=document.querySelector('#pj'+id)
   const start=performance.now()
   button.click()
   const visible=panel.getBoundingClientRect().height>0
   const ms=performance.now()-start
   if(!visible||!button.classList.contains('active'))throw Error('Failed to open '+id)
   return ms
  }
 },{once:true})
}

async function sample(browser,file){
 const context=await browser.newContext({viewport})
 try{
  const page=await context.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(instrument)
  await page.goto(pathToFileURL(file).href+'#rotor')
  const check=async()=>assert.match(await page.locator('#pjpanel').innerText(),/0\.05179/)
  const first=await page.evaluate(()=>window.rotorFirst)
  await check()
  const rerun=await page.evaluate(()=>window.rotorRerun())
  await check()
  const setup=await page.evaluate(()=>window.rotorTab('details'))
  const results=await page.evaluate(()=>window.rotorTab('results'))
  await check()
  assert.deepEqual(errors,[])
  return {first,rerun,setup,results}
 }finally{await context.close()}
}

function median(values){
 values.sort((a,b)=>a-b)
 const i=Math.floor(values.length/2)
 return +((values[i]+values[values.length-1-i])/2).toFixed(2)
}

async function main(){
 assert(Number.isSafeInteger(pairs)&&pairs>0,'Expected positive integer pair count')
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel,headless:true})
 try{
  const samples=[]
  for(let i=0;i<pairs;i++){
   const pair={}
   for(const key of i%2?['current','baseline']:['baseline','current']){
    pair[key]=await sample(browser,files[key])
   }
   samples.push(pair)
  }
  const medianMs={}
  for(const key of Object.keys(files)){
   medianMs[key]={}
   for(const action of Object.keys(samples[0][key])){
    medianMs[key][action]=median(samples.map(pair=>pair[key][action]))
   }
  }
  console.log(JSON.stringify({
   channel,version:browser.version(),viewport,pairs,
   method:'Fresh contexts, alternating order. #rotor navigation and rerun click to Computed, Setup and Results clicks to synchronous layout. Excludes subsequent paint and GPU completion.',
   medianMs,samplesMs:samples
  },null,2))
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
