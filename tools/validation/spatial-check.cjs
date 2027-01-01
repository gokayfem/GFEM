// Run with --native to compare independent instances of both Blood builds.
'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const mesh=require('../../src/mesh/surface'),fluid=require('../../src/fluids/sph'),scene=require('../../src/fluids/sph-scenes')
const native=process.argv.includes('--native')?require('../../src/solver/native-elements')():null
function run(input,engine){
 const s=fluid(input,engine)
 try{
  const start=performance.now()
  let steps=0
  while(s.time<.35){
   if(++steps>15000)throw Error('Unstable step size')
   s.step(.35-s.time)
  }
  const result=s.snapshot()
  return {result,ms:Math.round(performance.now()-start)}
 }finally{s.close()}
}
let refined
const surfaces=[],fluids=[]
try{
 for(const m of Object.values(require('../../src/mesh/surface-examples')()))for(const mode of ['tri','mixed','quad']){
  const start=performance.now(),a=mesh(m,{mode}),wasmMs=Math.round(performance.now()-start)
  if(native)assert.deepEqual(mesh(m,{mode},native),a)
  surfaces.push({case:m.name,mode,targetMm:m.length,inputVertices:m.vertices.length,vertices:a.vertices.length,
   faces:a.faces.length,quads:a.faces.filter(f=>f.length===4).length,minQuality:Math.min(...a.quality),...a.stats,wasmMs})
 }
 const model=require('../../src/mesh/surface-examples')().flange,options={mode:'quad',maxDeviation:1}
 const adapt=mesh(model,options)
 if(native)assert.deepEqual(mesh(model,options,native),adapt)
 assert(adapt.stats.sampleMax<=1&&adapt.faces.every(f=>f.length===4))
 refined={case:model.name,...options,vertices:adapt.vertices.length,faces:adapt.faces.length,
   minQuality:Math.min(...adapt.quality),...adapt.stats}
 for(const name of ['dam','collision','drop'])for(const scheme of ['WCSPH','PBF','DFSPH']){
  const input={...scene(name,12),scheme},a=run(input),s=a.result
  if(native)assert.deepEqual(run(input,native).result,s)
  let speed=0,maxX=0,kinetic=0
  for(let i=0;i<s.fluid;i++){
   const t=Math.hypot(...s.v.slice(3*i,3*i+3))
   speed=Math.max(speed,t);maxX=Math.max(maxX,s.x[3*i]);kinetic+=.5*s.mass*t*t
  }
  fluids.push({case:name,scheme,massKg:s.mass*s.fluid,fluid:s.fluid,t:s.time,steps:s.steps,
   maxCompressionPercent:100*Math.max(0,Math.max(...s.rho)/input.rho0-1),maxSpeed:speed,maxX,kineticJ:kinetic,wasmMs:a.ms})
 }
}finally{native?.close()}
fs.writeFileSync('spatial-results.json',JSON.stringify({platform:process.platform,exactNativeMatch:!!native,surfaces,fluids,refined},null,2)+'\n')
console.log('10 surface outputs and 9 fluid histories checked at final time.'+(native?' Native and Wasm results match exactly.':''))
