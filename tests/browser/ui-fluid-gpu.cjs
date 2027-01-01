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
  page.on('pageerror',e=>errors.push(e.stack))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.locator('#pages [data-page=fluids]').click()
  await page.locator('#flRun:enabled').waitFor({state:'attached'})
  const canvas=page.locator('#flCanvas')
  const result=await canvas.evaluate(c=>{
   const gl=c.getContext('webgl2'),style=document.querySelector('#flStyle')
   const counters=c.counters={alloc:0,upload:0}
   for(const [fn,key] of [['bufferData','alloc'],['bufferSubData','upload']]){
    const original=gl[fn]
    gl[fn]=function(...args){counters[key]++;return original.apply(this,args)}
   }
   function render(mode){
    style.value=mode
    style.dispatchEvent(new Event('change'))
    const pixels=new Uint8Array(c.width*c.height*4)
    gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    let blue=0,partial=0
    for(let i=0;i<pixels.length;i+=4){
     if(pixels[i]===23&&pixels[i+1]===72&&pixels[i+2]===175&&pixels[i+3]===255)blue++
     if(pixels[i+3]>0&&pixels[i+3]<255)partial++
    }
    return {blue,partial}
   }
   return {lit:render('lit'),flat:render('flat'),...counters,error:gl.getError()}
  })
  assert.equal(result.error,0)
  assert.equal(result.alloc+result.upload,0,'shading must reuse the uploaded data')
  assert(result.flat.blue>5000&&result.lit.blue<result.flat.blue/10,'stationary particles must match #1748af in flat mode')
  assert(result.flat.partial>0&&result.lit.partial===result.flat.partial)
  await page.locator('#flField').selectOption('density')
  await page.locator('#flStep').click()
  await page.waitForFunction(()=>document.querySelector('#flStatus').textContent==='Paused')
  const counts=await canvas.evaluate(c=>({...c.counters,error:c.getContext('webgl2').getError()}))
  assert.deepEqual(counts,{alloc:0,upload:2,error:0})
  assert.deepEqual(errors,[])
  console.log('Particle field colors, shading, coverage and buffer reuse passed.',result,counts)
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
