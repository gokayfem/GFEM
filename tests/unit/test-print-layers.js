'use strict'
const assert=require('node:assert/strict')
const {slice}=require('../../src/print/layers')
assert.equal(globalThis.PrintLayers.slice,slice)
function box(mesh,a,b){
 const n=mesh.vertices.length
 for(const z of [0,2])mesh.vertices.push([a,a,z],[b,a,z],[b,b,z],[a,b,z])
 for(let i=0;i<4;i++){
  const u=n+i,v=n+(i+1)%4
  mesh.faces.push([u,v,v+4],[u,v+4,u+4])
 }
 mesh.faces.push([n,n+2,n+1],[n,n+3,n+2],[n+4,n+5,n+6],[n+4,n+6,n+7])
 return mesh
}
const mesh=box({vertices:[],faces:[]},0,4)
const middle=slice(mesh,1)
assert.equal(middle.closed,true)
assert.equal(middle.area,16)
assert.equal(middle.segments.length,8)
assert.deepEqual(middle.hatch,[])
middle.segments.forEach(([,b],i)=>assert.deepEqual(b,middle.segments[(i+1)%8][0]))
assert.equal(slice(mesh,0).segments.length,4)
assert.equal(slice(mesh,0).area,16)
for(const z of [-1,2,3])assert.deepEqual(slice(mesh,z),{segments:[],hatch:[],area:0,closed:true})
const open=slice({...mesh,faces:mesh.faces.slice(1)},1,{spacing:1})
assert.equal(open.closed,false)
assert.equal(open.area,0)
assert.deepEqual(open.hatch,[])
const tetra={vertices:[[0,0,0],[4,0,0],[0,4,0],[0,0,4]],faces:[[0,2,1],[0,1,3],[1,2,3],[2,0,3]]}
assert.equal(slice(tetra,1).area,4.5)

box(mesh,1,3)
const ring=slice(mesh,1,{spacing:1})
assert.equal(ring.area,12)
assert.deepEqual(ring.hatch,[
 [[0,.5],[4,.5]],[[0,1.5],[1,1.5]],[[3,1.5],[4,1.5]],
 [[0,2.5],[1,2.5]],[[3,2.5],[4,2.5]],[[0,3.5],[4,3.5]]
])
const vertical=slice(mesh,1,{spacing:1,angle:90})
assert.equal(vertical.hatch.length,6)
for(const [a,b] of vertical.hatch)assert.equal(a[0],b[0])
box(mesh,1.5,2.5)
assert.equal(slice(mesh,1).area,13)
assert.throws(()=>slice(mesh,NaN))
assert.throws(()=>slice(mesh,1,{spacing:-1}))
assert.throws(()=>slice(mesh,1,{angle:Infinity}))
assert.throws(()=>slice(mesh,1,{spacing:1e-10}),RangeError)
assert.throws(()=>slice({...mesh,faces:[[1,2,999]]},1))
