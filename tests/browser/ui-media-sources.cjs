'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const open=name=>page.locator('#pages [data-page='+name+']').click()
  const inspect=name=>page.evaluate(name=>{
   const source=GFEMSources[name]()
   const {frames,frame,unit,lo,hi,closed,factor}=source
   let change=false,deformed=false,scalar=false
   const first=source.get(0),last=source.get(frames-1)
   for(const f of [first,last]){
    const a=f.triangles||f.points
    if(!(a instanceof Float32Array)||!a.length||a.length%(f.points?8:24)||!a.every(Number.isFinite))
     throw Error('Invalid vertex data for '+name)
    for(let i=0;i<a.length;i+=8){
     if(a[i+6]!==-1&&(a[i+6]<0||a[i+6]>1))throw Error('Unnormalized scalar')
     if(f.points&&a[i+7]<=0)throw Error('Invalid particle radius')
     if(a[i+6]>0)scalar=true
     if(a[i+3]||a[i+4]||a[i+5])deformed=true
     for(let k=0;k<6;k++)if(a[i+k]!== (first.triangles||first.points)[i+k])change=true
    }
   }
   if(frames>1&&(!change||!source.bounds||first.time===last.time))throw Error('Missing playback data for '+name)
   return {frames,frame,unit,lo,hi,closed,factor,deformed,scalar}
  },name)
  const lab=await inspect('lab')
  assert(lab.closed&&lab.deformed&&lab.scalar&&lab.hi>lab.lo&&lab.factor>0)
  assert.equal(lab.unit,'MPa')
  await open('motion')
  const checkMotion=()=>page.evaluate(()=>{
   const source=GFEMSources.motion(),reference=GFEMSources.motion({noStream:true})
   let geometry,previous
   for(const i of [0,37,100,37]){
    const sample=source.get(i),expected=reference.get(i)
    const skin=sample.motionSkin
    if(!skin||expected.motionSkin||!Object.getOwnPropertyDescriptor(sample,'triangles').get||
       skin.motion.length*2!==skin.geometry.length||skin.motion===previous||
       (geometry&&geometry!==skin.geometry))throw Error('Invalid Dynamics stream')
    geometry=skin.geometry
    previous=skin.motion
    const a=sample.triangles,b=expected.triangles
    if(a!==sample.triangles||a.length!==b.length||sample.time!==expected.time||
       !a.every((v,j)=>Object.is(v,b[j])))throw Error('Dynamics mismatch at frame '+i)
    a.fill(NaN)
   }
  })
  await checkMotion()
  const motion=await inspect('motion')
  assert.equal(motion.frames,101)
  assert.equal(motion.unit,'\xb5m')
  assert.equal(motion.frame,Number(await page.inputValue('#motTime')))
  await page.evaluate(()=>{
   window.savedMotion=GFEMSources.motion()
   window.endFrame=savedMotion.get(savedMotion.frames-1).triangles
  })
  await page.selectOption('#motMode','1')
  await checkMotion()
  assert.equal((await inspect('motion')).unit,'MPa')
  await page.evaluate(()=>{
   document.querySelector('#motZoom').value=1
   document.querySelector('#motTime').value=0
  })
  assert(await page.evaluate(()=>savedMotion.get(savedMotion.frames-1).triangles.every((v,i)=>v===endFrame[i])))
  await page.fill('#motForce','400')
  assert.match(await page.evaluate(()=>GFEMSources.motion().note),/previous solved run/i)
  await page.click('#motSolve')
  assert.doesNotMatch(await page.evaluate(()=>GFEMSources.motion().note),/previous solved run/i)
  await open('import')
  assert.equal((await inspect('import')).scalar,false)
  await page.click('#miSolve')
  const mesh=await inspect('import')
  assert(mesh.closed&&mesh.scalar&&!mesh.deformed&&mesh.hi>0)
  assert.equal(mesh.unit,'MPa')
  await page.selectOption('#miDisplay','u')
  assert.equal((await inspect('import')).unit,'mm')
  await open('remesh')
  await page.waitForSelector('#rmsave:enabled')
  const surface=await inspect('remesh')
  assert(surface.scalar&&!surface.closed&&surface.hi===1)
  await page.selectOption('#rmview','input')
  assert.equal((await inspect('remesh')).scalar,false)
  await open('fluids')
  await page.waitForSelector('#flStep:enabled')
  assert.equal((await inspect('fluids')).frames,1)
  await page.click('#flStep')
  await page.waitForSelector('#flStep:enabled')
  const fluid=await inspect('fluids')
  assert.equal(fluid.frames,2)
  assert.equal(fluid.unit,'m/s')
  await page.selectOption('#flField','density')
  assert.equal((await inspect('fluids')).unit,'kg/m\xb3')
  await page.evaluate(()=>{window.savedSource=GFEMSources.fluids()})
  await page.click('#flReset')
  await page.waitForSelector('#flStep:enabled')
  assert.equal((await inspect('fluids')).frames,1)
  assert(await page.evaluate(()=>savedSource.get(1).time!==savedSource.get(0).time))
  assert.deepEqual(errors,[])
  console.log('Media sources passed: static, dynamics, imported mesh, surface, fluid history')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
