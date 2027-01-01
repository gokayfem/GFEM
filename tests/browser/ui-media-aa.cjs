'use strict'
// Exercise the real renderer in isolation, without canvas scaling or screenshots.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const web=id=>readFileSync(join(__dirname,'../../web',id.endsWith('.glsl')?'shaders':'media','media'+id),'utf8')
const include=id=>web(id+'.glsl')
 .replace('/*sky*/',includeSky).replace('/*liquid*/',web('-liquid.glsl')).replace('/*pbr*/',web('-pbr.glsl'))
const includeSky=web('-env.glsl')+'\n'+web('-sky.glsl')
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage()
  const shaders=['.vert','.frag','-post','-aa'].map(include)
  await page.addScriptTag({content:'const gfemMediaShaders='+JSON.stringify(shaders)+';\n'+web('-effects.js')+';\n'+web('-render.js')})
  const results=await page.evaluate(()=>{
   const w=320,h=320
   const c=document.createElement('canvas'),engine=GFEMStage.render(c)
   const gl=c.getContext('webgl2')
   const points=(...ps)=>new Float32Array(ps.flatMap(([x,y,z=0])=>[-y,x,z,0,0,0,.55,0]))
   const bounds={center:[0,0,0],norm:1,extent:[1,1,1]}
   const src={closed:false,hi:1,lo:0}
   const p={yaw:0,pitch:90,roll:0,shape:1,zoom:1,load:1,cut:0,x:0,y:0,reveal:1,t:0}
   const s={light:0,sun:17,stage:3,blend:0,finish:2,rough:45,haze:0,tile:1,ev:0,azimuth:0,tilt:0,expression:'vec3(.75,.5,.25)'}
   function draw(data,aa,debug=0){
    engine.frame(w,h,data,src,bounds,p,{...s,aa,debug},Array(6).fill('#4080ff'),1)
    const frame=new Uint8Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,frame)
    if(gl.getError())throw Error('WebGL error')
    return frame
   }
   // Compare sloping coverage with the exact mean of 32 evenly spaced
   // vertical slices of each pixel. Leave out the two end vertices.
   const slopes=[.147,.39,-.72,.95].map(m=>{
    const y=x=>-.025+m*x
    const data={triangles:points([-.9,y(-.9)],[.9,y(.9)],[0,.975])}
    function stats(aa){
     // Flat normals give a constant known color, with no tone mapping,
     // ambient occlusion or bright bevel at a foreground boundary.
     const frame=draw(data,aa,1)
     let error=0,partial=0,drift=0
     for(let x=38;x<w-38;x++){
      const mid=h*.5*(1+y((x+.5)*2/w-1))
      for(let row=Math.floor(mid)-2;row<=Math.floor(mid)+2;row++){
       let exact=0
       for(let i=0;i<32;i++)exact+=Math.max(0,Math.min(1,row+1-mid-m*((i+.5)/32-.5)))/32
       const pos=(row*w+x)*4,alpha=frame[pos+3]
       error+=Math.abs(alpha/255-exact)
       if(alpha>0&&alpha<255)partial++
       for(let k=0;k<3;k++)drift=Math.max(drift,Math.abs(frame[pos+k]-alpha*(k===2?1:.5)))
      }
     }
     return {error,partial,drift}
    }
    return {m,off:stats(false),on:stats(true)}
   })
   const tri={triangles:points([-.84,-.66],[.91,.305],[.35,.93])}
   const changed=[0,1,2,3,4].map(pass=>{
    const a=draw(tri,false,pass),b=draw(tri,true,pass)
    return a.reduce((sum,value,i)=>sum+(value!==b[i]),0)
   })
   const member={lines:points([-.92,-.34],[.92,.64])}
   const mass=frame=>frame.reduce((sum,v,i)=>sum+(i%4===3?v/255:0),0)
   const wire=mass(draw(member,true))/mass(draw(member,false))
   const dot={points:points([0,0])}
   dot.points[7]=.23
   const sphere=mass(draw(dot,true))/mass(draw(dot,false))
   engine.clear()
   return {slopes,changed,wire,sphere}
  })
  console.log(JSON.stringify(results))
  for(const {m,on,off} of results.slopes){
   assert(on.error<off.error*.8,'coverage error at slope '+m)
   assert(on.partial>100&&off.partial===0)
   assert(on.drift<3,'fringe at slope '+m)
  }
  assert(results.changed[0]>0&&results.changed[1]>0)
  assert.deepEqual(results.changed.slice(2),[0,0,0])
  assert(Math.abs(results.wire-1)<.25)
  assert(Math.abs(results.sphere-1)<.02)
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
