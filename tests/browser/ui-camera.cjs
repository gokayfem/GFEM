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
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const views=[
   ['lab','gpu','ink','v_fit','#vtk:enabled'],
   ['elements','elgpu','elink','elfit','#elresults:enabled'],
   ['fluids','flCanvas','flOverlay','flFit','#flRun:enabled'],
   ['remesh','rmgpu','rmoverlay','rmfit','#rmsave:enabled']
  ]
  for(const [name,gpu,overlay,fit,ready] of views){
   await page.locator('#pages [data-page='+name+']').click()
   await page.locator(ready).waitFor({state:'attached'})
   const camera=()=>page.locator('#'+gpu).evaluate(async canvas=>{
    // Let deferred pointer and wheel handlers paint before reading the shader.
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    const gl=canvas.getContext('webgl2'),program=gl.getParameter(gl.CURRENT_PROGRAM)
    const read=key=>Array.from(gl.getUniform(program,gl.getUniformLocation(program,key)))
    return {scale:read('scale').slice(0,2),eye:read(canvas.id==='elgpu'?'c':'eye'),
     offset:read(['gpu','elgpu'].includes(canvas.id)?'offset':'pan')}
   })
   const box=await page.locator('#'+overlay).boundingBox()
   const x=box.x+box.width/2,y=box.y+box.height/2
   const drag=async(button,dx,dy)=>{
    await page.mouse.move(x,y)
    await page.mouse.down({button})
    await page.mouse.move(x+dx,y+dy,{steps:3})
    await page.mouse.up({button})
    return camera()
   }
   const start=await camera()
   const orbit=await drag('left',115,60)
   const pan=await drag('middle',40,-30)
   await page.mouse.wheel(0,-120)
   const zoom=await camera()
   const rotatedZoom=await drag('left',-67,102)
   await page.locator('#'+fit).click()
   const fitted=await camera()
   console.log(name,'scale X (start, orbit, pan, wheel, fit)',[start,orbit,pan,zoom,fitted].map(c=>c.scale[0].toPrecision(6)).join(' '))
   try{
    assert.notDeepEqual(orbit.eye,start.eye,'orbit must rotate the camera')
    assert.deepEqual(orbit.scale,start.scale,'orbit changed scale')
    assert.notDeepEqual(pan.offset,orbit.offset,'pan must translate the camera')
    assert.deepEqual(pan.scale,orbit.scale,'pan changed scale')
    assert(zoom.scale.every((s,i)=>s>pan.scale[i]),'wheel must zoom in')
    assert.deepEqual(rotatedZoom.scale,zoom.scale,'orbit changed a custom zoom')
    if(gpu!=='gpu')assert.deepEqual(rotatedZoom.offset,zoom.offset,'orbit moved the pivot')
    assert.deepEqual(fitted.eye,rotatedZoom.eye,'fit changed orientation')
    assert.notDeepEqual(fitted.scale,zoom.scale,'fit retained zoom')
    assert.notDeepEqual(fitted.offset,zoom.offset,'fit retained pan')
   }catch(e){errors.push(name+' '+e.message)}
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
