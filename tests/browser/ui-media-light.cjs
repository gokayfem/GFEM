'use strict'
// Run against an offline GFEM bundle. Optional second argument saves inspection stills.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const fs=require('node:fs')

function observeGPU(){
 // Inspect only the offscreen contexts created while the studio is open.
 const gl2=WebGL2RenderingContext.prototype
 const result=window.lightTest={errors:[],draws:0,compiler:[],uploads:[]}
 for(const name of ['drawArrays','compileShader','texImage2D']){
  const original=gl2[name]
  gl2[name]=function(...args){
   const out=original.apply(this,args)
   if(!this.canvas.isConnected&&document.querySelector('#mediaStudio[open]')){
    if(name==='drawArrays'){
     result.draws++
     const error=this.getError()
     if(error)result.errors.push(error)
    }
    if(name==='compileShader'&&!this.getShaderParameter(args[0],this.COMPILE_STATUS))
     result.compiler.push(this.getShaderInfoLog(args[0]))
    if(name==='texImage2D'&&args.length===6&&args[5].width>8)
     result.uploads.push([args[5].width,args[5].height])
   }
   return out
  }
 }
}
function readFrame(){
 const c=document.createElement('canvas')
 c.width=320;c.height=180
 const g=c.getContext('2d')
 g.drawImage(document.querySelector('#msPreview'),0,0,c.width,c.height)
 const data=g.getImageData(0,0,c.width,c.height).data
 let total=0,r=0,gSum=0,b=0,diff=0,intersect=0
 const prior=window.lightTest.previous
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<250)continue
  total++;r+=data[i];gSum+=data[i+1];b+=data[i+2]
  if(prior?.[i+3]>=250){
   intersect++
   for(let j=0;j<3;j++)diff+=Math.abs(data[i+j]-prior[i+j])
  }
 }
 window.lightTest.previous=data
 return {total,r:r/total,g:gSum/total,b:b/total,delta:intersect?diff/(3*intersect):0}
}

async function main(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1200,height:800}})
  page.setDefaultTimeout(18000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack||e.message))
  await page.addInitScript(observeGPU)
  const el=id=>page.locator('#ms'+id)
  const tab=name=>page.locator('#mediaStudio [data-tab='+name+']').click()
  const select=(id,n)=>el(id).selectOption(String(n))
  const set=(id,v)=>el(id).fill(String(v))
  const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  const photos=process.argv[3]
  if(photos)fs.mkdirSync(photos,{recursive:true})
  async function shot(label,threshold){
   await settle()
   assert.deepEqual(errors,[])
   assert(!await el('Status').evaluate(x=>x.classList.contains('error')),await el('Status').innerText())
   const p=await page.evaluate(readFrame)
   if(photos)await el('Preview').screenshot({path:join(photos,label+'.png')})
   console.log(label,p.total,'pixels, RGB',...[p.r,p.g,p.b].map(Math.round),'delta',p.delta.toFixed(2))
   assert(p.total>2000&&Number.isFinite(p.r),label+' missing geometry')
   if(threshold!=null)assert(p.delta>threshold,label+' changed only '+p.delta)
   return p
  }
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  const field=()=>page.evaluate(()=>{
   const s=GFEMSources.project()
   return [s.field,s.hi,s.factor,s.frames]
  })
  const original=await field()
  assert(Math.abs(original[1]-.051794)<.00001)
  await page.click('#mediaOpen')
  assert.deepEqual(errors,[])
  await page.waitForSelector('#mediaStudio[open]')
  assert(await el('Stage').isVisible(),await el('Status').innerText())
  await select('Stage',3)
  await el('Labels').uncheck()
  await set('Blend',0)
  await select('Finish',0)
  await el('Outdoor').uncheck()
  const studio=await shot('studio')
  assert(studio.total<40000)
  await el('Outdoor').check()
  await set('Sun',18)
  await set('Rough',20)
  await el('Shadows').check()
  await shot('titanium',5)
  await set('Rough',90)
  await shot('rough',2)
  await set('Rough',35)
  await shot('polished',2)
  await select('Finish',1)
  const copper=await shot('copper',5)
  assert(copper.r>copper.b+12)
  await select('Finish',3)
  const snow=await shot('snow',8)
  assert(snow.b>copper.b)
  await el('Shadows').uncheck()
  await shot('without-shadow',.1)
  await el('Shadows').check()
  await shot('with-shadow',.1)
  await el('Bake').click()
  await el('Stop').waitFor({state:'hidden'})
  await shot('baked',.1)
  await el('Unbake').click()
  await shot('unbaked',.1)
  await set('Ev',-1.4)
  const dim=await shot('exposure',4)
  assert(dim.r<snow.r)
  await set('Ev',0)
  await select('Finish',4)
  await shot('stone',5)
  await set('Blend',100)
  await shot('field',5)
  await set('Blend',0)
  await select('Stage',4)
  const sky=await shot('sky')
  assert.equal(sky.total,320*180)
  await set('Haze',95)
  await shot('haze',1)
  await set('Haze',10)
  await select('Stage',3)
  await shot('bare')
  await tab('Shader')
  await el('Rock').click()
  await page.waitForFunction(()=>lightTest.uploads.length>=2)
  await shot('rock',2)
  await set('Tile',5.2)
  await shot('tiling',1)
  for(const name of ['Thin film','Luminous contours','Layered alloy']){
   await select('Effect',name)
   await shot(name,3)
  }
  await select('Effect','Custom')
  async function compile(code){
   await set('Expression',code)
   await el('Compile').click()
   await settle()
  }
  await compile('vec3(.94,.03,.02)')
  const red=await shot('red',8)
  assert(red.r>red.g+40)
  // All tokens pass the vocabulary check. This must fail inside the GPU compiler.
  await compile('vec2(0.3, 0.9)')
  const log=await page.evaluate(()=>lightTest.compiler)
  assert.equal(log.length,1,JSON.stringify(log))
  assert.match(log[0],/error/i)
  assert.match(await el('Compiler').innerText(),/error|convert|type/i)
  assert.equal((await page.evaluate(readFrame)).delta,0,'Rejected expression changed the preview')
  await compile('vec3(.01,.90,.3)')
  const green=await shot('green',30)
  assert(green.g>green.r+40)
  const gpu=await page.evaluate(()=>({errors:lightTest.errors,draws:lightTest.draws,uploads:lightTest.uploads}))
  assert.deepEqual(gpu.errors,[])
  assert(gpu.draws>20)
  await page.click('#gfemBack')
  assert.deepEqual(await field(),original)
  await page.click('#pages [data-page=fluids]')
  await page.waitForSelector('#flStep:enabled')
  await page.click('#mediaOpen')
  await select('Stage',3)
  await el('Labels').uncheck()
  const beads=await shot('beads')
  await el('Liquid').check()
  const liquid=await shot('water',5)
  assert(liquid.total>beads.total&&liquid.b>liquid.r+20)
  await select('Stage',4)
  await shot('water-sky')
  assert.deepEqual(await page.evaluate(()=>lightTest.errors),[])
  assert.deepEqual(errors,[])
  console.log('Studio lighting and GLSL tests passed',gpu)
 }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
