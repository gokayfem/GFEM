'use strict'
const assert=require('node:assert/strict')
const remesh=require('../../src/mesh/surface')
const {readOBJ,writeOBJ}=require('../../src/io/surface-io')
const distance=require('../../src/mesh/surface-distance')

// Identical connectivity and no preset metadata. Only the input coordinates
// distinguish the flat sheet from the corrugated one.
function panel(scale,angle,curved){
 const vertices=[],faces=[],c=Math.cos(angle),s=Math.sin(angle)
 for(let j=0;j<=8;j++)for(let i=0;i<=16;i++){
  const x=i+(curved ? 0.12*Math.sin(j):0),y=j,z=curved?1.2*Math.sin(.81*x)+.25*Math.cos(.9*y):0
  const k=vertices.push([c*x-s*z+3,y-5,s*x+c*z+7].map(v=>v*scale))-1
  if(i&&j)faces.push([k-18,k-17,k],[k-18,k,k-1])
 }
 return readOBJ(writeOBJ({vertices,faces}))
}
for(const [scale,angle] of [[.01,.3],[1,0],[100,1.7]])for(const curved of [false,true])for(const mode of ['mixed','tri','quad']){
 const mesh=panel(scale,angle,curved)
 const length=3*scale
 const result=remesh(mesh,{length,mode,preserveShape:true})
 const {stats,faces,vertices}=result
 assert.equal(stats.deviationLimit,.05*length)
 assert.equal(stats.conforming,curved)
 assert.equal(stats.components,1)
 assert.equal(stats.euler,1)
 assert(Math.abs(stats.area/stats.inputArea-1)<1e-8)
 assert(distance(mesh,readOBJ(writeOBJ(result))).sampleMax<scale*1e-8)
 if(!curved)assert(vertices.length<mesh.vertices.length)
 if(mode==='quad')assert(faces.every(f=>f.length===4))
 if(mode==='tri')assert(faces.every(f=>f.length===3))
}
console.log('Shape preservation passed for flat and corrugated OBJ surfaces across scales and orientations.')
