'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')

async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  for(const forceCPU of [false,true]){
   const page=await browser.newPage({viewport:{width:1440,height:920}})
   const errors=[]
   page.on('pageerror',err=>errors.push(err.message))
   if(forceCPU)await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
   await page.goto(pathToFileURL(join(__dirname,'../../dist/GFEM.html')).href)
   await page.click('#pages [data-page=geometry]')
   if(process.env.GFEM_SAMPLE_RECIPE)await page.setInputFiles('#geoFile',process.env.GFEM_SAMPLE_RECIPE)
   else await openModel(page,'studio')
   await page.waitForFunction(()=>document.querySelector('#geoLabel').innerText.includes('objects')&&
    ['CPU','WebGPU'].includes(document.querySelector('#geoCanvas').dataset.compute))
   const result=await page.evaluate(async()=>{
    const mesh=GFEMGeometry.build(studioDemo()),ref=prepareGeometryView(mesh),calc=prepareGeometryView(mesh,true)
    const {corners,groups,applyNormals}=calc.job
    const gpu=await GFEMStudioCompute.smooth(corners,groups,()=>true)
    applyNormals(gpu)
    let maxError=0
    for(let i=0;i<calc.data.length;i++)maxError=Math.max(maxError,Math.abs(calc.data[i]-ref.data[i]))
    return {maxError,areaError:Math.abs(ref.area-mesh.report.area),backend:document.querySelector('#geoBackend').textContent,
     gpu:!!gpu,gl:document.querySelector('#geoCanvas').getContext('webgl2').getError()}
   })
   console.log(result)
   assert.equal(result.gl,0)
   assert(result.areaError<1e-5)
   assert(result.maxError<1e-4)
   if(forceCPU||process.env.REQUIRE_WEBGPU)assert.equal(result.gpu,!forceCPU)
   assert.equal(result.backend,'Blood · '+(result.gpu?'WebGPU':'CPU')+' normals · WebGL2')
   await page.click('#geoFront')
   for(const mode of ['rendered','quality']){
    await page.selectOption('#geoMode',mode)
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    assert.equal(await page.isVisible('#geoQuality'),mode==='quality')
    if(!forceCPU&&process.env.GFEM_PREVIEW_DIR)await page.screenshot({path:join(process.env.GFEM_PREVIEW_DIR,'GFEM-'+mode+'.png')})
   }
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
