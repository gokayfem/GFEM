'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')

async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(30000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const open=async(name,ready)=>{
   await page.locator('#pages [data-page='+name+']').evaluate(b=>b.click())
   if(ready)await page.locator(ready).waitFor({state:'attached'})
  }

  // Context loss and restoration.
  for(const [name,gpu,ready] of [['fluids','flCanvas','#flRun:enabled'],['remesh','rmgpu','#rmsave:enabled'],
   ['printing','prGPU','#prView:enabled'],['motion','motCanvas','#motSolve:enabled']]){
   await open(name,ready)
   const result=await page.locator('#'+gpu).evaluate(async canvas=>{
    const gl=canvas.getContext('webgl2'),ext=gl.getExtension('WEBGL_lose_context')
    const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    const once=type=>new Promise(r=>canvas.addEventListener(type,e=>setTimeout(()=>r(e.defaultPrevented)),{once:true}))
    const inspect=()=>{
     const program=gl.getParameter(gl.CURRENT_PROGRAM)
     if(!program||!gl.isProgram(program))return null
     return {eye:Array.from(gl.getUniform(program,gl.getUniformLocation(program,'eye'))),
      bytes:gl.getBufferParameter(gl.ARRAY_BUFFER,gl.BUFFER_SIZE),error:gl.getError()}
    }
    await frames()
    const before=inspect()
    const lost=once('webglcontextlost')
    ext.loseContext()
    const prevented=await lost
    const restored=once('webglcontextrestored')
    ext.restoreContext()
    await restored
    await frames()
    return {before,prevented,after:inspect()}
   })
   assert(result.before?.bytes>0,name+' drew before loss')
   assert(result.prevented,name+' allows restoration')
   assert.deepEqual(result.after,result.before,name+' restored scene')
  }

  // Refinement comparison runs in a worker and matches the in-page fallback.
  await open('lab','#vtk:enabled')
  const compare=async fallback=>{
   const busy=await page.evaluate(fallback=>{
    const Native=window.Worker
    window.workers=0
    window.Worker=class extends Native{constructor(...a){if(fallback)throw Error('blocked');super(...a);window.workers++}}
    try{document.getElementById('refine').click()}finally{window.Worker=Native}
    return document.getElementById('refinement').getAttribute('aria-busy')
   },fallback)
   assert.equal(busy,'true','comparison returns before solving')
   await page.locator('#refinement:not([aria-busy]) tbody tr').first().waitFor()
   return page.locator('#refinement').evaluate(el=>({rows:el.querySelectorAll('tbody tr').length,html:el.innerHTML,workers:window.workers}))
  }
  const remote=await compare(false)
  assert.equal(remote.workers,1)
  assert.equal(remote.rows,3)
  const local=await compare(true)
  assert.equal(local.html,remote.html)
  await page.evaluate(()=>{document.getElementById('refine').click();refresh()})
  await page.waitForTimeout(300)
  assert.equal(await page.locator('#refinement').textContent(),'','a new solve cancels the comparison')

  // Custom support values are assigned as properties.
  const custom=await page.evaluate(()=>{
   update(()=>{p.bc='custom';p.custom=[.01,0,0,null,null,null]})
   focusPane('bc')
   const a=document.getElementById('move0'),b=document.getElementById('move3')
   return [a.value,a.hasAttribute('value'),b.disabled,b.value]
  })
  assert.deepEqual(custom,['0.01',false,true,''])

  // Geometry: debounced recipe checks and cached undo.
  await open('geometry','#geoCanvas[data-graphics]')
  await page.click('#geoNew')
  await page.evaluate(()=>{
   window.builds={scene:0,shape:0}
   for(const [api,key] of [[GFEMScene,'scene'],[GFEMGeometry,'shape']]){
    const build=api.build
    api.build=(...a)=>{window.builds[key]++;return build(...a)}
   }
  })
  const stats=await page.textContent('#geoStats')
  await page.click('#geoUndo')
  assert.notEqual(await page.textContent('#geoStats'),stats)
  await page.click('#geoRedo')
  assert.equal(await page.textContent('#geoStats'),stats)
  assert.equal(await page.evaluate(()=>window.builds.scene),0,'undo reuses the built mesh')
  const typed=await page.evaluate(()=>{
   const t=document.getElementById('geoRecipe')
   for(let i=0;i<5;i++){t.value+=' ';t.dispatchEvent(new Event('input'))}
   return window.builds.shape
  })
  assert.equal(typed,0,'typing does not rebuild')
  await page.waitForFunction(()=>!document.getElementById('geoParams').inert)
  assert.equal(await page.evaluate(()=>window.builds.shape),1,'one check after typing stops')
  await page.evaluate(()=>{
   const t=document.getElementById('geoRecipe')
   t.value='{';t.dispatchEvent(new Event('input'))
   document.getElementById('geoReset').click()
  })
  await page.waitForTimeout(450)
  assert.equal(await page.textContent('#geoError'),'','reset cancels a pending check')

  // Closing Combine solids releases its context.
  const released=await page.evaluate(async()=>{
   const contexts=[]
   for(let i=0;i<3;i++){
    document.getElementById('geoCombine').click()
    const box=document.querySelector('.gs-solid')
    contexts.push(box.querySelector('canvas').getContext('webgl2'))
    box.close()
    await new Promise(r=>setTimeout(r,50))
   }
   return contexts.every(gl=>gl.isContextLost())
  })
  assert(released,'disposed views free their contexts')
  assert.deepEqual(errors,[])
  console.log('Context recovery, background refinement, cached undo and context release passed')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
