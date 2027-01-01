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
  const open=name=>page.locator('#pages [data-page='+name+']').click()
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  await open('import')
  const mesh=page.locator('#miView')
  // Capture the projected vertices, excluding the translated axes.
  await mesh.evaluate(c=>{
   const ctx=c.getContext('2d')
   for(const fn of ['moveTo','lineTo']){
    const original=ctx[fn]
    ctx[fn]=function(x,y){
     if(!this.getTransform().e)c.vertices.push([x,y])
     return original.call(this,x,y)
    }
   }
   c.vertices=[]
  })
  let initial
  for(const turns of [0,6,12]){
   await page.locator('#miReset').click()
   for(let i=0;i<turns;i++)await mesh.press('ArrowRight')
   await mesh.evaluate(c=>{c.vertices=[]})
   await mesh.press('ArrowUp')
   await settle()
   const result=await mesh.evaluate((c,yaw)=>{
    const nodes=readMSH(demoMSH).X
    const mid=[0,1,2].map(i=>{
     const a=nodes.map(q=>q[i])
     return (Math.max(...a)+Math.min(...a))/2
    })
    const x=nodes.map(q=>(q[0]-mid[0])*Math.cos(yaw)+(q[1]-mid[1])*Math.sin(yaw))
    const px=c.vertices.map(q=>q[0]-c.clientWidth/2)
    const inside=c.vertices.every(([x,y])=>x>0&&x<c.clientWidth&&y>0&&y<c.clientHeight)
    return {inside,left:Math.min(...px)/Math.min(...x),right:Math.max(...px)/Math.max(...x)}
   },.52+.16*turns)
   assert(result.inside)
   assert(result.left>0&&Math.abs(result.left-result.right)<1e-6,'mesh pivot drift')
   if(!turns)initial=result.left
   assert(Math.abs(result.left-initial)<1e-6,'mesh scale changed during orbit')
  }
  await open('motion')
  const motion=page.locator('#motCanvas')
  await motion.waitFor()
  async function scale(){
   await settle()
   const {s,aspect,bound,eye}=await motion.evaluate(c=>{
    const gl=c.getContext('webgl2'),p=gl.getParameter(gl.CURRENT_PROGRAM)
    const uniform=k=>Array.from(gl.getUniform(p,gl.getUniformLocation(p,k)))
    const s=uniform('scale'),eye=uniform('eye')
    const v=new Float32Array(gl.getBufferParameter(gl.ARRAY_BUFFER,gl.BUFFER_SIZE)/4)
    gl.getBufferSubData(gl.ARRAY_BUFFER,0,v)
    let bound=0
    for(let i=0;i<v.length;i+=6)bound=Math.max(bound,Math.hypot(v[i],v[i+1],v[i+2]))
    return {s,aspect:c.width/c.height,bound:bound*Math.max(...s),eye}
   })
   assert(bound>0&&bound<1,'deformed vertices must fit at every angle')
   assert(Math.abs(s[0]*aspect-s[1])<1e-7)
   return {s,eye}
  }
  const start=await scale()
  for(let i=0;i<9;i++)await motion.press('ArrowUp')
  const rotated=await scale()
  assert.notDeepEqual(start.eye,rotated.eye)
  assert.deepEqual(start.s,rotated.s)
  await page.locator('#motZoom').press('End')
  const amplified=await scale()
  for(const key of ['Home','End']){
   await page.locator('#motTime').press(key)
   assert.deepEqual((await scale()).s,amplified.s)
  }
  await page.setViewportSize({width:850,height:1000})
  await scale()
  assert.deepEqual(errors,[])
  console.log('Imported Mesh orbit and Dynamics orbit, deformation, time and resize passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
