'use strict'
const assert=require('node:assert/strict')
require('../../web/media/media-bake.js')
const bounds={center:[0,0,0],norm:1,extent:[1,1,1]}
const palette=['#000000','#0000ff','#00ffff','#00ff00','#ffff00','#ff0000']
const vertex=([x,y,z],v=-1)=>[x,y,z,0,0,0,v,0]
const floor=[],walls=[]
const rim=[[-.5,-.5,0],[.5,-.5,0],[.5,.5,0],[-.5,.5,0]]
for(let i=0;i<4;i++){
 const a=rim[i],b=rim[(i+1)%4],c=[b[0],b[1],.95],d=[a[0],a[1],.95]
 floor.push(...vertex([0,0,0]),...vertex(a),...vertex(b))
 for(const p of [a,b,c,c,d,a])walls.push(...vertex(p,1))
}
const bake=(a,shape=0)=>bakeGFEMLight(Float32Array.from(a),bounds,shape,palette)
async function run(){
 const plane=await bake(floor)
 assert.equal(plane.length,floor.length/2)
 assert(plane.every((v,i)=>v===(i%4===3?1:0)))
 const sloped=await bake(floor.map((v,i)=>i%8===2?.5*floor[i-2]-.45*floor[i-1]:v))
 assert.deepEqual(sloped,plane)
 const cavity=[...floor,...walls],light=await bake(cavity)
 assert(light.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
 assert(light[3]<.65,'Expected occlusion, got '+light[3])
 assert(light[0]>.025&&light[1]===0&&light[2]===0,'Expected red indirect light')
 const reversed=await bake(cavity.slice(0,8).concat(cavity.slice(16,24),cavity.slice(8,16),cavity.slice(24)))
 assert.deepEqual(reversed.slice(0,4),light.slice(0,4))
 const moved=walls.map((x,i)=>i%8===5?-.95:x)
 const open=await bake([...floor,...moved],1)
 assert(open[3]>light[3]+.3)
 const abort=new AbortController()
 await assert.rejects(bakeGFEMLight(Float32Array.from(cavity),bounds,1,palette,msg=>{
  if(msg.startsWith('Tracing'))abort.abort()
 },abort.signal),{name:'AbortError'})
 await assert.rejects(bakeGFEMLight(Float32Array.from(cavity),bounds,1,palette,null,abort.signal),{name:'AbortError'})
 await assert.rejects(bakeGFEMLight(new Float32Array(300003*8),bounds,1,palette),/300,000/)
 await assert.rejects(bake([NaN,...floor.slice(1)]),/bounds/)
 console.log('Bake passed: open plane, cavity, red bounce, winding, displacement, cancellation and limits',Array.from(light.slice(0,4)))
}
run().catch(e=>{console.error(e);process.exitCode=1})
