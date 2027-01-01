'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')

// Identify the offscreen WebGL canvas from the actual preview draw.
function probe(){
 const ctx=CanvasRenderingContext2D.prototype,draw=ctx.drawImage
 const q=window.probe={draws:0,images:[]}
 ctx.drawImage=function(canvas,...args){
  if(this.canvas.id==='msPreview'){
   q.draws++
   if(!q.gl){
    q.gl=canvas.getContext('webgl2')
    q.ext=q.gl.getExtension('WEBGL_lose_context')
    const upload=q.gl.texImage2D
    q.gl.texImage2D=function(...params){
     if(params.at(-1) instanceof HTMLImageElement)q.images.push(params.at(-1))
     return upload.apply(this,params)
    }
   }
  }
  return draw.call(this,canvas,...args)
 }
}
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  await page.evaluate(probe)
  async function recover(){
   await page.evaluate(()=>probe.ext.loseContext())
   await page.locator('#msStatus.error').filter({hasText:'GPU connection lost'}).waitFor()
   assert.match(await page.textContent('#msPlay'),/Play/)
   assert.equal(await page.textContent('#msRate'),'')
   const before=await page.evaluate(()=>probe.draws)
   await page.evaluate(()=>probe.ext.restoreContext())
   await page.waitForFunction(n=>probe.draws>n&&!probe.gl.isContextLost(),before)
   assert.equal(await page.evaluate(()=>probe.gl.getError()),0)
   assert.ok(await page.isEnabled('#msSeek'))
  }
  await page.click('#mediaOpen')
  await page.waitForFunction(()=>probe.draws>0)
  await page.click('#mediaStudio [data-tab=Shader]')
  await page.click('#msRock')
  await page.waitForFunction(()=>probe.images.length>=2)
  await page.click('#msPlay')
  await page.waitForFunction(()=>document.querySelector('#msRate').textContent.length>0)
  const count=await page.evaluate(()=>probe.images.length)
  await recover()
  assert.ok(await page.evaluate(n=>probe.images.slice(0,n).every(img=>probe.images.slice(n).includes(img)),count))
  await page.click('#gfemBack')
  await page.click('#pages [data-page=fluids]')
  await page.waitForSelector('#flStep:enabled')
  await page.click('#mediaOpen')
  await page.click('#msLive')
  await page.locator('#msStatus').filter({hasText:'Live SPH'}).waitFor()
  await recover()
  assert.match(await page.textContent('#msLive'),/Run fluids live/)
  assert.equal(await page.inputValue('#msSeek'),'10000')
  assert.deepEqual(errors,[])
  console.log('Media context recovery passed for textured playback and live fluids')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
