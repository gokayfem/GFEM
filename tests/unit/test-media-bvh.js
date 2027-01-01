'use strict'
const assert=require('node:assert/strict')
require('../../web/media/media-bvh')
const bounds={center:[0,0,0],norm:1}
const build=(triangles,shape=0,normals,maxLeaf)=>gfemMediaBVH({triangles},bounds,shape,normals,maxLeaf)
const v=(x,y,z=0)=>[x,y,z,0,0,0,-1,0]
const a=v(0,0),b=v(1,0),c=v(0,1),d=v(0,0,1)
for(const [data,expected] of [
 [[a,b,c,a,c,d],[0,2,0,0,0,1]],
 [[a,b,c,v(1e-7,0),c,d],[0,2,0,0,0,1]],
 [[a,b,c,a,c,v(-1,0)],[0,0,0,0,0,0]],
 [[a,b,c,a,c,d,c,a,v(-1,1)],[0,0,0,0,0,0,0,0,0]],
 [[a,a,a],[0,0,0]]]){
 const {mesh}=build(new Float32Array(data.flat()))
 assert.ok(mesh.every(Number.isFinite))
 assert.deepEqual([...mesh.subarray(0,data.length*8).filter((x,i)=>i%8===7)],expected)
}
// A square split across b-c. Only its first triangle touches the vertical
// wall across a-b, but the bevel must continue across the diagonal at b.
const tiles=[a,b,c, b,v(1,1),c, b,a,d, b,v(2,0),v(2,1)]
const folded=build(new Float32Array(tiles.flat())).mesh
assert.deepEqual(folded,build(new Float32Array(tiles.flat()),0,null,1).mesh)
assert.equal(folded.length,28*4)
const refs=i=>[...folded.subarray(96+4*i,100+4*i)]
let wall=0,upper=0
for(let i=0;i<4;i++){
 const normal=folded[24*i+6]
 const edges=refs(i)
 assert.equal(edges.filter(Boolean).length,1)
 const corner=edges[0]-1
 assert.ok(folded[corner*8+7]>0)
 assert.equal(folded[corner*8+6],normal,'Crease must be on the same side')
 if(normal===1)upper++
 else wall++
}
assert.equal(upper,3)
assert.equal(wall,1)
const p=new Float32Array([a,b,c].flat());p[3]=2
const normals=new Float32Array(Array(3).fill([1,0,0,0,1,0]).flat())
const flat=build(p,.5,normals)
assert.deepEqual(flat.lo,[0,0,0])
assert.deepEqual(flat.hi,[1,1,0])
assert.equal(flat.mesh[0],1)
assert.equal(flat.mesh[4],Math.fround(Math.SQRT1_2))
assert.equal(flat.mesh[5],Math.fround(Math.SQRT1_2))
assert.throws(()=>build(new Float32Array(200001*24)))
assert.throws(()=>build(new Float32Array(24).fill(NaN)))
// Deterministic scene, compared against direct intersections in input order.
let seed=135
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
function random(n){
 const a=new Float32Array(24*n)
 for(let i=0;i<n;i++){
  let x=rand()*2-1,y=rand()*2-1,z=rand()*2-1
  for(let j=0;j<3;j++)a.set([x+rand()*.08,y+rand()*.08,z+rand()*.08,0,0,0,rand(),0],24*i+8*j)
 }
 return a
}
const triangles=random(2051)
function verify({tree,mesh,count},limit){
 assert.equal(tree.length,count*8)
 assert.equal(tree.byteLength,tree.buffer.byteLength)
 let emitted=0
 function check(i){
  const t=8*i,next=tree[t+3],code=tree[t+7]
  assert.ok(next>i&&next<=count)
  if(code===-1){
   const right=check(i+1)
   assert.equal(check(right),next)
  }else{
   assert.equal(code>>2,emitted)
   assert.equal(next,i+1)
   const len=(code&3)+1
   assert.ok(len<=limit)
   for(let f=0;f<len;f++,emitted++)for(let j=0;j<3;j++)for(let k=0;k<3;k++){
    const x=mesh[24*emitted+8*j+k]
    assert.ok(x>=tree[t+k]&&x<=tree[t+k+4])
   }
  }
  return next
 }
 assert.equal(check(0),count)
 assert.equal(emitted,mesh.length/28)
}
const repeated=new Float32Array(Array(4).fill([a,b,c]).flat(2))
assert.equal(build(repeated).count,1)
assert.throws(()=>build(repeated,0,null,5))
const scenes=[1,2,3,4].map(limit=>{
 const scene=build(triangles,0,null,limit)
 verify(scene,limit)
 verify(build(repeated,0,null,limit),limit)
 return scene
})
assert.equal(scenes[0].count,4101)
assert.ok(scenes[3].count<4101)
for(const scene of scenes)assert.deepEqual(scene.mesh,scenes[0].mesh)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const diff=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
function hit(m,i,o,r){
 const a=m.subarray(i,i+3),b=m.subarray(i+8,i+11),c=m.subarray(i+16,i+19)
 const u=diff(b,a),v=diff(c,a),s=diff(o,a),p=cross(r,v),q=cross(s,u),det=dot(u,p)
 const x=dot(s,p)/det,y=dot(r,q)/det,z=dot(v,q)/det
 return x>=0&&y>=0&&x+y<=1&&z>0?z:Infinity
}
function traverse({tree,mesh,count},o,r,stats){
 let fast=Infinity
 for(let i=0;i<count;){
  stats.nodes++
  const t=8*i
  let near=0,far=fast
  for(let k=0;k<3;k++){
   const a=(tree[t+k]-o[k])/r[k],b=(tree[t+k+4]-o[k])/r[k]
   near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b))
  }
  if(near>far){i=tree[t+3];continue}
  const code=tree[t+7]
  if(code>=0)for(let f=0;f<=(code&3);f++){
   stats.triangles++
   fast=Math.min(fast,hit(mesh,24*((code>>2)+f),o,r))
  }
  i++
 }
 return fast
}
const stats=scenes.map(()=>({nodes:0,triangles:0}))
let hits=0
for(let attempt=0;attempt<1000;attempt++){
 const o=[rand()*2-1,rand()*2-1,3],r=[rand()*.2-.1,rand()*.2-.1,-1]
 let brute=Infinity
 for(let i=0;i<triangles.length;i+=24)brute=Math.min(brute,hit(triangles,i,o,r))
 scenes.forEach((scene,i)=>assert.equal(brute,traverse(scene,o,r,stats[i])))
 if(brute<Infinity)hits++
}
assert.ok(hits>100)
console.log('1000 ray checks per limit',hits,'hits',stats)
