'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')

const url=pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href
const views=[
 ['lab','gpu','ink','#vtk:enabled'],
 ['project','pjgpu','pjink','#pjrun:enabled'],
 ['elements','elgpu','elink','#elresults:enabled'],
 ['fluids','flCanvas','flOverlay','#flRun:enabled'],
 ['remesh','rmgpu','rmoverlay','#rmsave:enabled'],
 ['printing','prGPU','prOverlay','#prView:enabled'],
 ['motion','motCanvas','motCanvas','#motSolve:enabled']
]
const settle=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
const open=async(page,name,ready)=>{
 await page.locator('#pages [data-page='+name+']').evaluate(b=>b.click())
 if(ready)await page.locator(ready).waitFor({state:'attached'})
 await settle(page)
}
const camera=(page,gpu)=>page.locator('#'+gpu).evaluate(async canvas=>{
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 const gl=canvas.getContext('webgl2'),program=gl.getParameter(gl.CURRENT_PROGRAM)
 const read=key=>Array.from(gl.getUniform(program,gl.getUniformLocation(program,key)))
 const field=['elgpu','pjgpu'].includes(canvas.id)
 return {scale:read('scale')[0],eye:read(field?'c':'eye'),offset:read(field||canvas.id==='gpu'?'offset':'pan')}
})
// Synthetic touches exercise the shared gesture handler without a touch device.
const gesture=(page,id,moves)=>page.locator('#'+id).evaluate((canvas,moves)=>{
 const box=canvas.getBoundingClientRect(),cx=box.left+box.width/2,cy=box.top+box.height/2
 const send=(type,i,[x,y])=>canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,
  pointerId:40+i,pointerType:'touch',isPrimary:i===0,button:type==='pointermove'?-1:0,
  clientX:cx+x,clientY:cy+y}))
 // The first finger reaches the viewport's own handler, which may capture it.
 const capture=canvas.setPointerCapture
 canvas.setPointerCapture=()=>{}
 try{
  moves[0].forEach((p,i)=>send('pointerdown',i,p))
  for(const step of moves.slice(1))step.forEach((p,i)=>send('pointermove',i,p))
  moves.at(-1).forEach((p,i)=>send('pointerup',i,p))
 }finally{canvas.setPointerCapture=capture}
},moves)

async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.setDefaultTimeout(20000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  await page.goto(url)
  for(const [name,gpu,input,ready] of views){
   await open(page,name,ready)
   const canvas=page.locator('#'+input)
   assert.equal(await canvas.evaluate(c=>c.tabIndex),0,name+' canvas is focusable')
   assert(await canvas.getAttribute('aria-label'),name+' canvas has a name')
   const start=await camera(page,gpu)
   await canvas.press('ArrowRight')
   const orbit=await camera(page,gpu)
   assert.notDeepEqual(orbit.eye,start.eye,name+' arrow orbit')
   await canvas.press('Shift+ArrowRight')
   const pan=await camera(page,gpu)
   assert.deepEqual(pan.eye,orbit.eye,name+' pan keeps orientation')
   assert.notDeepEqual(pan.offset,orbit.offset,name+' Shift+arrow pan')
   await canvas.press('+')
   const zoom=await camera(page,gpu)
   assert(zoom.scale>pan.scale,name+' + zooms in')
   await canvas.press('-')
   assert((await camera(page,gpu)).scale<zoom.scale,name+' - zooms out')
   // Chords and workspace letters stay with their owners.
   const kept=await canvas.evaluate(c=>[{key:'ArrowLeft',ctrlKey:true},{key:'+',metaKey:true},{key:'-',altKey:true},{key:'x'}]
    .map(init=>c.dispatchEvent(new KeyboardEvent('keydown',{...init,cancelable:true}))))
   assert.deepEqual(kept,[true,true,true,true],name+' leaves other keys alone')

   const before=await camera(page,gpu)
   await gesture(page,input,[[[-40,0],[40,0]],[[-10,20],[70,20]]])
   const moved=await camera(page,gpu)
   assert.deepEqual(moved.eye,before.eye,name+' two-finger pan keeps orientation')
   assert.notDeepEqual(moved.offset,before.offset,name+' two-finger pan')
   assert(Math.abs(moved.scale/before.scale-1)<1e-3,name+' two-finger pan keeps scale')
   await gesture(page,input,[[[-40,0],[40,0]],[[-60,0],[60,0]]])
   const pinched=await camera(page,gpu)
   assert(Math.abs(pinched.scale/moved.scale-1.5)<.02,name+' pinch zoom '+pinched.scale/moved.scale)
  }

  // Keyboard probing.
  for(const [name,input,out] of [['lab','ink','probed'],['project','pjink','pjprobe'],['elements','elink','elprobe']]){
   await open(page,name)
   const canvas=page.locator('#'+input),text=()=>page.locator('#'+out).textContent()
   await canvas.press('Enter')
   assert.match(await text(),/Element \d+/,name+' Enter probes')
   await canvas.press('p')
   const field=page.locator('.viewProbe input')
   await field.fill('3')
   await field.press('Enter')
   assert.match(await text(),/Element 3\b/,name+' probe field')
   assert(await canvas.evaluate(c=>document.activeElement===c),name+' focus returns')
   await canvas.press(']')
   assert.match(await text(),/Element 4\b/,name+' next element')
   await canvas.press('[')
   assert.match(await text(),/Element 3\b/,name+' previous element')
   assert.match(await page.locator('#'+name+' .viewLive').textContent(),/Element 3\b/)
   await canvas.press('p')
   await field.press('Escape')
   assert.equal(await field.count(),0)
   assert(await canvas.evaluate(c=>document.activeElement===c))
  }
  await open(page,'lab')
  await page.locator('#ink').press('i')
  assert.equal(await page.inputValue('#orient'),'iso','workspace shortcut still works on the canvas')

  // Geometry viewport.
  await open(page,'geometry','#geoCanvas[data-graphics]')
  const geo=page.locator('#geoCanvas')
  const axis=()=>page.locator('.gs-compass button').first().evaluate(async b=>{
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   return b.style.transform
  })
  const iso=await axis()
  await geo.press('ArrowLeft')
  assert.notEqual(await axis(),iso)
  await geo.press('g')
  assert.equal(await page.inputValue('#geoTool'),'move')
  await geo.press('v')

  // Narrow layout keeps the primary command reachable.
  await page.setViewportSize({width:390,height:844})
  const reachable=id=>page.locator('#'+id).evaluate(b=>{
   const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
   return r.width>0&&r.left>=0&&r.right<=innerWidth&&b.contains(hit)
  })
  for(const [name,id] of [['lab','solve'],['project','pjrun'],['elements','elsolve'],['fluids','flRun'],
   ['remesh','rmrun'],['printing','pr3MF'],['import','miSolve'],['motion','motSolve'],['coupon','cpSolve']]){
   await open(page,name)
   assert(await reachable(id),id+' reachable at 390px')
   const fits=await page.locator('#'+id).evaluate(b=>{
    const bar=b.closest('#ribbon,#pjCommands,#elbar,.sp-bar,.sTools')
    bar.scrollLeft=bar.scrollWidth
    return bar.scrollHeight<=bar.clientHeight+1
   })
   assert(fits,name+' strip fits vertically')
   assert(await reachable(id),id+' reachable after scrolling')
   if(process.env.GFEM_PREVIEW_DIR){
    await page.locator('#'+id).evaluate(b=>b.closest('#ribbon,#pjCommands,#elbar,.sp-bar,.sTools').scrollLeft=0)
    await settle(page)
    await page.screenshot({path:join(process.env.GFEM_PREVIEW_DIR,'narrow-'+name+'.png')})
   }
  }
  await open(page,'elements')
  await page.evaluate(()=>{document.getElementById('elcancel').hidden=false})
  await settle(page)
  assert(await reachable('elcancel'),'cancel replaces solve while running')
  await page.evaluate(()=>{document.getElementById('elcancel').hidden=true})
  await open(page,'lab')
  const backing=await page.locator('#viewTools .expandView').evaluate(b=>getComputedStyle(b).backgroundColor)
  assert.equal(backing,'rgb(255, 255, 255)','expand control has an opaque backing')
  assert.deepEqual(errors,[])
  console.log('Keyboard orbit, zoom, probing, touch gestures and narrow command strips passed')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
