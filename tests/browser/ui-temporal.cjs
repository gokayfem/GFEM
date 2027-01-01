'use strict'
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage()
  page.on('console',msg=>{if(['error','warning'].includes(msg.type()))console.warn(msg.text())})
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href+'#rotor')
  const results=await page.evaluate(()=>{
   const bounds={center:[0,0,0],norm:1,extent:[1,1,1]}
   const source={closed:false,hi:1,lo:0}
   const palette=Array(6).fill('#4080ff')
   const camera={yaw:0,pitch:90,roll:0,shape:1,zoom:1,load:1,cut:0,x:0,y:0,reveal:1,t:0,index:0}
   const settings={aa:true,debug:0,light:0,sun:17,stage:3,blend:0,finish:2,rough:45,haze:0,
    tile:1,ev:0,azimuth:0,tilt:0,expression:'base'}
   // Sloped strips about two pixels wide with transparent gaps.
   const vertices=[]
   for(let y=-.5;y<.5;y+=.1){
    const point=(x,d)=>[-(y+.33*x+d),x,0,.04,0,0,.55,0]
    const a=point(-.85,0),b=point(.85,0),c=point(.85,.016),d=point(-.85,.016)
    vertices.push(...a,...b,...c,...a,...c,...d)
   }
   const data={triangles:new Float32Array(vertices)}
   function renderer(temporal){
    const canvas=document.createElement('canvas'),engine=GFEMStage.render(canvas)
    const gl=canvas.getContext('webgl2')
    function draw({p={},s={},motion=true,w=256,h=256,mesh=data,src=source}={}){
     engine.frame(w,h,mesh,src,bounds,{...camera,...p},{...settings,...s,temporal},palette,1,null,motion)
     const frame=new Uint8Array(w*h*4)
     gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,frame)
     const error=gl.getError()
     if(error||gl.isContextLost())throw Error('WebGL readback failed '+error)
     return frame
    }
    return {draw,engine}
   }
   const preview=renderer(true),spatial=renderer(false),results={}
   const pan={x:.003,y:.003,t:.02}
   function compare(name,options){
    const a=preview.draw(options),b=spatial.draw(options)
    let changed=0,coverage=0,ghosts=0
    for(let i=0;i<a.length;i+=4){
     if(a[i+3]!==b[i+3])coverage++
     if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3]){
      changed++
      if(!b[i+3])ghosts++
     }
    }
    results[name]={...preview.engine.history,changed,coverage,ghosts}
   }
   compare('cold')
   compare('pan',{p:pan})
   compare('continued',{p:{x:.006,y:.006,t:.04}})
   // Seed each transition with matching geometry and settings so the
   // camera pan would accumulate if the invalidation were missing.
   for(const [name,options] of Object.entries({
    sample:{p:{...pan,index:1}},load:{p:{...pan,load:.8}},clip:{p:{...pan,cutting:true}},
    jump:{p:{...pan,t:.6}},turn:{p:{...pan,yaw:35}},shape:{p:{...pan,shape:2}},
    resize:{w:272},replacement:{mesh:{...data}},source:{src:{...source}},
    finish:{s:{finish:1}},debug:{s:{debug:1}},still:{motion:false}
   })){
    preview.draw()
    compare(name,{p:pan,...options})
   }
   compare('restart')
   preview.engine.clear()
   spatial.engine.clear()
   return results
  })
  console.log(JSON.stringify(results))
  for(const [name,r] of Object.entries(results)){
   assert.equal(r.unavailable,false,name)
   const valid=name==='pan'||name==='continued'
   assert.equal(r.used,valid,name)
   if(valid){
    assert(r.active&&r.coverage>100,'history should affect thin edge coverage')
    assert.equal(r.ghosts,0,'history leaked onto empty pixels')
   }else assert.equal(r.changed,0,name+' differs from spatial reference')
  }
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
