'use strict'
const openModel=require('../browser/open-model.cjs')
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')

function refinedThermal(){
 const P=require('../../src/project/project'),p=P.empty('Refined thermal bar')
 const {model,options}=P.example('thermal')
 const nodes=[],elements=[],groups={Root:[],Tip:[]}
 const nx=64,ny=10,nz=6
 const node=(x,y,z)=>(x*(ny+1)+y)*(nz+1)+z
 for(let x=0;x<=nx;x++)for(let y=0;y<=ny;y++)for(let z=0;z<=nz;z++)nodes.push([x*2,y*2,z*2])
 const corners=require('../../src/mesh/shapes').Hex8.nodes
 for(let x=0;x<nx;x++)for(let y=0;y<ny;y++)for(let z=0;z<nz;z++){
  const ids=corners.map(([a,b,c])=>node(x+(1+a)/2,y+(1+b)/2,z+(1+c)/2))
  elements.push({type:'Hex8',nodes:ids})
  if(x===0)groups.Root.push([0,4,7,3].map(i=>ids[i]))
  if(x===nx-1)groups.Tip.push([1,2,6,5].map(i=>ids[i]))
 }
 P.addModel(p,{nodes,elements,groups,props:model.props},'thermal',{...options,couple:false})
 return p
}

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1420,height:910}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack||e.message))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.click('[data-page=project]')
  await page.click('#pjnew')
  if(process.argv.includes('--large')){
   const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.click('#pjopen')])
   await picker.setFiles({name:'refined.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(refinedThermal()))})
   await page.waitForFunction(()=>!document.querySelector('#pjrun').disabled)
  }else{
   await openModel(page,'thermal','project')
  }
  await page.click('#pjrun')
  await page.locator('#pjcancel').waitFor({state:'hidden',timeout:45000})
  await page.selectOption('#pjUnits','si')
  const result=await page.evaluate(async()=>{
   const check=(ok,msg)=>{if(!ok)throw Error(msg)}
   const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i])
   const bytes=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength)
   const slider=document.querySelector('#pjtime'),before=slider.value
   const adapter=gfemFiniteElementSource
   let args,src
   // Capture the actual displayed reference coordinates, interpolation and
   // solved fields, then force the generic path on the same saved samples.
   try{
    gfemFiniteElementSource=input=>{args=input;return adapter(input)}
    src=GFEMSources.project()
   }finally{gfemFiniteElementSource=adapter}
   check(src.frames>=3&&src.closed&&src.factor===0&&src.unit==='K','Expected the solid thermal history')
   const {frames}=args.res.mediaHistory
   const fallback=adapter({...args,res:{...args.res,mediaHistory:null,steps:{frames}}})
   check(!adapter({...args,factor:1}).get(0).scalarSkin,'Moving geometry used static path')
   const incomplete={...args.res,mediaHistory:{frames:[frames[0],{}],index:0}}
   check(!adapter({...args,res:incomplete}).get(0).scalarSkin,'Incomplete history used static path')
   const oversized=adapter({...args,skins:Array(50001).fill(args.skins[0])})
   check(!oversized.get(0).scalarSkin,'Oversized template allocated')
   const control={...src,get(index){
    const sample=fallback.get(index)
    sample.time=src.get(index).time
    return sample
   }}
   const first=src.get(0),n=first.triangles.length/8
   const bounds=GFEMStage.box(first,src.bounds)
   const palette=GFEMShot.palettes.Lagoon
   const mid=Math.floor(src.frames/2),last=src.frames-1
   const ids=[0,mid,last,1,mid,0,last]
   for(let i=0;i<src.frames;i++){
    const a=src.get(i),b=fallback.get(i)
    check(!b.scalarSkin&&a.scalarSkin.geometry===first.scalarSkin.geometry,'Template identity')
    check(same(bytes(a.triangles),bytes(b.triangles)),'Vertex or field mismatch at '+i)
    check(a.triangles===a.triangles&&a.triangles!==first.triangles,'Frame ownership')
   }
   check(!same(first.scalarSkin.field,src.get(last).scalarSkin.field),'No change in temperature')
   const glb=async source=>new Uint8Array(await gfemMediaGLB(source,mid,{shape:1},{palette}).arrayBuffer())
   check(same(await glb(src),await glb(control)),'GLB changed')
   const photo=gfemMediaBVH(src.get(mid),bounds),refPhoto=gfemMediaBVH(fallback.get(mid),bounds)
   check(same(bytes(photo.mesh),bytes(refPhoto.mesh))&&same(bytes(photo.tree),bytes(refPhoto.tree)),'Photo geometry changed')
   function makeRenderer(){
    const canvas=document.createElement('canvas')
    const renderer=GFEMStage.render(canvas),gl=canvas.getContext('webgl2')
    const writes=[]
    for(const name of ['bufferData','bufferSubData']){
     const fn=gl[name].bind(gl)
     gl[name]=(...args)=>{
      const a=args[name==='bufferData'?1:2]
      if(a?.byteLength)writes.push(a.byteLength)
      return fn(...args)
     }
    }
    return {writes,render(data,i,smooth=true){
     const pose={yaw:-58,pitch:24,roll:0,x:0,y:0,zoom:.89,load:1,shape:1,reveal:1,t:0,cutting:i%2===1,cut:0}
     const opts={finish:0,blend:100,light:0,stage:3,debug:i%3===0?2:0,caps:true,smooth,
      rough:32,ev:0,haze:0,tile:1,expression:'base',azimuth:0,tilt:0,sun:18,shadows:true,outdoor:i%3===1}
     renderer.frame(400,240,data,src,bounds,pose,opts,palette,1)
     const pixels=new Uint8Array(4*400*240)
     gl.readPixels(0,0,400,240,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
     check(!gl.getError()&&pixels.includes(255),'GPU error or empty view')
     return pixels
    }}
   }
   const fast=makeRenderer(),regular=makeRenderer()
   for(const [i,index] of ids.entries()){
    const d=src.get(index)
    // Fail if the fast path accidentally materializes interleaved triangles.
    const guarded=new Proxy(d,{get(obj,key){
     check(key!=='triangles','Unnecessary triangle expansion')
     return obj[key]
    }})
    check(same(fast.render(guarded,i),regular.render(fallback.get(index),i)),'Pixel mismatch at '+i)
   }
   const uploaded=a=>a.reduce((sum,v)=>sum+v,0)
   const scalarBytes=uploaded(fast.writes),originalBytes=uploaded(regular.writes)
   check(fast.writes.filter(v=>v===4*n).length===ids.length,'Expected one scalar upload per sample')
   for(const size of [32*n,24*n])check(fast.writes.filter(v=>v===size).length===1,'Repeated geometry or normal upload')
   check(scalarBytes<originalBytes,'No transfer reduction')
   for(const [sample,smooth] of [[fallback.get(mid),false],[src.get(0),false],[src.get(last),true],[fallback.get(0),true]]){
    const ref={triangles:sample.triangles}
    check(same(fast.render(sample,2,smooth),regular.render(ref,2,smooth)),'Layout or smoothing transition')
   }
   function time(source){
    let checkValue=0
    const t=performance.now()
    for(let i=0;i<1000;i++){
     const d=source.get(i%src.frames)
     checkValue+=d.scalarSkin?d.scalarSkin.field[i%n]:d.triangles[i%n*8+6]
    }
    return [performance.now()-t,checkValue]
   }
   const a=time(src),b=time(fallback)
   check(a[1]===b[1]&&before===slider.value,'Timing values or source timeline changed')
   return {frames:src.frames,vertices:n,renders:ids.length,scalarBytes,originalBytes,samplingMsPer1000:[a[0],b[0]]}
  })
  console.log(result)
  await page.click('#mediaOpen')
  await page.locator('#msPreview').waitFor()
  await page.fill('#msSeek','3000')
  await page.waitForFunction(()=>document.querySelector('#msClock').textContent.includes('1.80'))
  assert.equal(await page.locator('#msStatus.error').count(),0)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
