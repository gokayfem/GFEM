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
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  for(const [name,id] of [['project','pj'],['elements','el']]){
   await page.locator('#pages [data-page='+name+']').click()
   const view=page.locator('#'+id+'view'),menu=view.getByLabel('View orientation')
   await menu.waitFor()
   const camera=()=>view.locator('#'+id+'gpu').evaluate(async canvas=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    const gl=canvas.getContext('webgl2'),program=gl.getParameter(gl.CURRENT_PROGRAM)
    const read=key=>Array.from(gl.getUniform(program,gl.getUniformLocation(program,key)))
    return {eye:read('c'),scale:read('scale').slice(0,2),offset:read('offset')}
   })
   const box=await view.boundingBox()
   await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
   await page.mouse.wheel(0,-160)
   const zoom=await camera()
   await menu.selectOption({label:'Iso'})
   const iso=await camera()
   if(id==='pj'){
    const probe=view.locator('#pjprobe')
    await probe.evaluate(p=>p.textContent='Element 1234 · node 5678 · displacement 0.001 mm')
    const readout=await probe.boundingBox(),cube=await view.locator('.orientationCube').boundingBox()
    assert.ok(readout.x+readout.width<=cube.x)
    assert.ok(readout.height<60,'Probe must not obstruct the model')
    await probe.evaluate(p=>p.textContent='')
   }
   assert.ok(iso.eye.every((v,i)=>Math.abs(v-(i===2?1:-1)/Math.sqrt(3))<1e-6))
   assert.equal(await view.locator('polygon:visible').count(),3)
   await view.locator('polygon[data-axis="+Z"]').click()
   assert.equal(await menu.inputValue(),'4')
   for(let n=0;n<6;n++){
    await menu.selectOption(String(n))
    const {eye,scale,offset}=await camera()
    assert.ok(eye.every((v,i)=>Math.abs(v-(i===(n>>1)?n%2?-1:1:0))<1e-6))
    assert.deepEqual(scale,zoom.scale)
    assert.deepEqual(offset,zoom.offset)
    assert.equal(await view.locator('polygon:visible').count(),1)
   }
   await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
   await page.mouse.down()
   await page.mouse.move(box.x+box.width/2+80,box.y+box.height/2+90,{steps:4})
   await page.mouse.up()
   await camera()
   assert.equal(await menu.inputValue(),'')
   assert.equal(await view.locator('polygon:visible').count(),3)
   await view.evaluate(v=>v.style.width='300px')
   await view.locator('.orientationCube[data-size=menu]').waitFor()
   assert.ok(await menu.isVisible())
   assert.ok(await view.locator('.orientationCube svg').isHidden())
   console.log(name,'orientation passed')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
