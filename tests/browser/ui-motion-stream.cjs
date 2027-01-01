'use strict'
const openModel=require('./open-model.cjs')
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack||e.message))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.click('[data-page=elements]')
  await openModel(page,'Hex20','elements')
  await page.waitForFunction(()=>/^Solved/.test(document.querySelector('#elstatus').textContent))
  const results=await page.evaluate(()=>{
   const check=(ok,msg)=>{if(!ok)throw Error(msg)}
   const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i])
   // Hardware rasterizers may round a few channels differently between draw layouts.
   const close=(a,b)=>{
    let off=0
    if(a.length!==b.length)return false
    for(let i=0;i<a.length;i++){
     const d=Math.abs(a[i]-b[i])
     if(d>4||d&&++off>a.length/4000)return false
    }
    return true
   }
   const adapter=gfemFiniteElementSource
   let input
   try{
    gfemFiniteElementSource=a=>{input=a;return adapter(a)}
    GFEMSources.elements()
   }finally{gfemFiniteElementSource=adapter}
   const {skins,U,factor}=input
   check(factor&&input.closed&&skins.every(s=>s.inds.length===8),'Expected solved quadratic solid')
   // Synthetic saved history on the real Hex20 skin and interpolation grid.
   // Neighboring cells disagree at shared nodes. Some contact faces are absent.
   const frames=[0,.5,1,-.25].map((scale,i)=>({
    time:i/8,U:U.map(v=>v.map(x=>scale*x)),
    cellPressure:Object.fromEntries(skins.map(({e})=>[e.id,(e.id+i)%4/3])),
    contact:{faceMean:skins.map(({inds},j)=>({face:inds,value:(j+i)%5/4}))}
   }))
   const peak=Math.max(...U.map(v=>Math.hypot(...v.slice(0,3))))
   function guard(sample){
    return new Proxy(sample,{get(obj,key){
     check(key!=='triangles','Live renderer requested interleaved triangles')
     return obj[key]
    }})
   }
   function makeRenderer(){
    const canvas=document.createElement('canvas'),stage=GFEMStage.render(canvas)
    const gl=canvas.getContext('webgl2')
    const writes=[]
    for(const name of ['bufferData','bufferSubData']){
     const original=gl[name].bind(gl)
     gl[name]=(...args)=>{
      const a=args[name==='bufferData'?1:2]
      if(a?.byteLength)writes.push(a.byteLength)
      return original(...args)
     }
    }
    return {writes,draw(data,source,bounds,smooth,cutting,outdoor){
     const pose={yaw:-58,pitch:24,roll:0,x:0,y:0,zoom:.89,load:1,shape:1,reveal:1,t:0,cutting,cut:0}
     const options={finish:0,blend:100,light:0,stage:3,debug:0,caps:true,smooth,rough:32,ev:0,haze:0,
      tile:1,expression:'base',azimuth:0,tilt:0,sun:18,shadows:true,outdoor}
     stage.frame(320,200,data,source,bounds,pose,options,GFEMShot.palettes.Lagoon,1)
     const pixels=new Uint8Array(320*200*4)
     gl.readPixels(0,0,320,200,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
     check(!gl.getError()&&pixels.includes(255),'GPU error or empty render')
     return pixels
    }}
   }
   const fast=makeRenderer(),ref=makeRenderer(),results=[]
   for(const qty of ['u','fluidP','meanP']){
    const range=[0,qty==='u'?peak:1]
    const args={...input,qty,range,limits:range,faceValues:null,res:{steps:{frames}}}
    const src=adapter(args),control=adapter({...args,noStream:true})
    const geometry=src.get(0).motionSkin.geometry,n=geometry.length/8
    const bounds=GFEMStage.box({triangles:geometry},src.bounds)
    fast.writes.length=ref.writes.length=0
    let first
    const sequence=[0,3,1,2,0,3,2]
    for(const [i,index] of sequence.entries()){
     const sample=src.get(index),full=control.get(index)
     check(sample.motionSkin.geometry===geometry&&!full.motionSkin,'Wrong layout')
     check(sample.time===full.time&&sample.time===frames[index].time+' s','Time mismatch')
     const opts=[bounds,i!==3&&i!==4,i===2||i===3,i===6]
     const pixels=fast.draw(guard(sample),src,...opts)
     check(close(pixels,ref.draw(full,control,...opts)),qty+' pixel mismatch at draw '+i)
     if(i===0)first=pixels
     if(i===1)check(!same(first,pixels),'Playback did not change image')
     const expanded=src.get(index).triangles
     check(expanded.length===full.triangles.length&&expanded.every((v,k)=>Object.is(v,full.triangles[k])),qty+' vertex mismatch')
    }
    const total=writes=>writes.reduce((sum,v)=>sum+v,0)
    const streamed=total(fast.writes),original=total(ref.writes)
    check(fast.writes.filter(v=>v===32*n).length===1,'Geometry re-uploaded')
    check(fast.writes.filter(v=>v===16*n).length===sequence.length,'Motion upload count')
    check(streamed<original,'Expected fewer uploaded bytes')
    results.push({qty,vertices:n,renders:sequence.length,streamed,original})
    // Switch both layouts on the same VAO, including a smoothing change.
    for(const source of [control,src,control]){
     const sample=source.get(2),opts=[bounds,source===src,false,false]
     check(close(fast.draw(source===src?guard(sample):sample,source,...opts),
      ref.draw(control.get(2),control,...opts)),'Layout transition')
    }
    if(qty==='u')GFEMSources.elements=()=>({...src,get(i){window.lastSample=i;return guard(src.get(i))}})
   }
   return results
  })
  console.table(results)
  await page.click('#mediaOpen')
  await page.locator('#msPreview').waitFor()
  await page.fill('#msSeek','3000')
  await page.waitForFunction(()=>window.lastSample===1&&document.querySelector('#msClock').textContent.includes('1.80'),null,{timeout:5000})
  assert.equal(await page.locator('#msStatus.error').count(),0)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
