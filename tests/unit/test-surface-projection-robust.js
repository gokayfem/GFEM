'use strict'
const assert=require('node:assert/strict')
const project=require('../../src/mesh/surface-project')
const distance=require('../../src/mesh/surface-distance')

// In a narrow oblique triangle, the rounded cross product can be far enough
// from perpendicular to move a projected vertex by more than the face width.
const a=[0,0,0],b=[1.2,1.3,1.7],c=b.map((x,i)=>.7*x+(i===2?1e-10:0))
const interior=b.map((x,i)=>.3*x+.4*c[i])
for(const vertices of [[a,b,c],[a,c,b],[b,c,a],[b,a,c],[c,a,b],[c,b,a]]){
 const mesh={vertices,faces:[[0,1,2]]},closest=project(mesh)
 for(const p of [...vertices,interior]){
  const q=closest(p)
  assert(Math.hypot(...q.map((v,i)=>v-p[i]))<1e-14, p+' projected to '+q)
 }
 assert(distance(mesh,mesh).sampleMax<1e-14)
}

// Squaring the unscaled normal used to underflow or overflow, even though
// the coordinates and squared distances are comfortably representable.
for(const size of [1e-90,1e90]){
 const closest=project({vertices:[[0,0,0],[size,0,0],[0,size,0]],faces:[[0,1,2]]})
 assert.deepEqual(closest([size/4,size/4,size]),[size/4,size/4,0])
}
console.log('Projection preserves narrow oblique triangles and handles extreme uniform scales.')
