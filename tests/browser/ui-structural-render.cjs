'use strict'
// Run against an isolated build using the same environment as ui-camera.cjs.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  await page.addInitScript(()=>{
   window.uploads=[]
   for(const key of ['bufferData','bufferSubData']){
    const proto=WebGL2RenderingContext.prototype,original=proto[key]
    proto[key]=function(...args){
     if(this.canvas.id==='gpu')window.uploads.push([key,args[key==='bufferData'?1:2].byteLength])
     return original.apply(this,args)
    }
   }
  })
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const stats=()=>page.evaluate(()=>({
   uploads:window.uploads,
   extents:document.getElementById('extents').textContent,
   error:document.getElementById('gpu').getContext('webgl2').getError()
  }))
  const start=await stats()
  assert.equal(start.error,0)
  assert.ok(start.extents.includes('MPa'))
  assert.equal(start.uploads.length,3)
  await page.locator('#magnify').selectOption('auto')
  const scaled=await stats()
  assert.equal(scaled.extents,start.extents)
  assert.deepEqual(scaled.uploads.slice(3),[['bufferSubData',start.uploads[2][1]]])
  await page.locator('#bands').selectOption('9')
  await page.locator('#v_mesh').click()
  await page.locator('#orient').selectOption('front')
  assert.deepEqual(await stats(),scaled)
  const canLose=await page.evaluate(()=>{
   window.loss=document.getElementById('gpu').getContext('webgl2').getExtension('WEBGL_lose_context')
   window.loss?.loseContext()
   return !!window.loss
  })
  if(canLose){
   const software=page.locator('#hint').filter({hasText:'Software preview'})
   await software.waitFor({state:'attached'})
   await page.evaluate(()=>window.loss.restoreContext())
   await software.waitFor({state:'detached'})
   const restored=await stats()
   assert.equal(restored.error,0)
   assert.equal(restored.extents,start.extents)
   assert.deepEqual(restored.uploads.slice(-3),start.uploads)
  }
  assert.deepEqual(errors,[])
  console.log('Static Structural uploads',scaled.uploads,'context restoration',canLose?'passed':'unavailable')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
