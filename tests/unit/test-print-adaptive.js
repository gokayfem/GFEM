'use strict'
const assert=require('node:assert/strict')
const {slice}=require('../../src/print/adaptive')
const layers=require('../../src/print/layers')
assert.equal(globalThis.PrintAdaptive.slice,slice)
const mesh={vertices:[],faces:[]}
function box(x,y,width){
 const n=mesh.vertices.length
 for(const z of [0,2])mesh.vertices.push([x,y,z],[x+width,y,z],[x+width,y+width,z],[x,y+width,z])
 for(let i=0;i<4;i++){
  const a=n+i,b=n+(i+1)%4
  mesh.faces.push([a,b,b+4],[a,b+4,a+4])
 }
 mesh.faces.push([n,n+2,n+1],[n,n+3,n+2],[n+4,n+5,n+6],[n+4,n+6,n+7])
}
box(30,10,8)
const stress=new Float32Array(12)
const options={spacing:2,stress,nozzle:.6}
const uniform=spacing=>layers.slice(mesh,1,{spacing})
assert.deepEqual(slice(mesh,1,options),uniform(2))
assert.deepEqual(slice(mesh,1,{spacing:2}),uniform(2))
stress.fill(120)
assert.deepEqual(slice(mesh,1,options),uniform(1))
assert.deepEqual(slice(mesh,1,{...options,nozzle:1.25}),uniform(1.25))
assert.deepEqual(slice(mesh,1,{...options,spacing:.2}),uniform(.6))
assert.deepEqual(slice(mesh,1,{stress}),uniform(0))
assert.deepEqual(slice(mesh,3,options),layers.slice(mesh,3))
for(const invalid of [[],stress.slice(1),Array(12).fill(NaN),Array(12).fill(-1)])
 assert.throws(()=>slice(mesh,1,{...options,stress:invalid}))
assert.throws(()=>slice(mesh,1,{...options,nozzle:0}))
assert.throws(()=>slice(mesh,1,{...options,spacing:-1}))
assert.throws(()=>slice(mesh,1,{...options,spacing:.00001,nozzle:.00001}),RangeError)

// The two islands share hatch rows. Stress is confined to the first.
box(54,10,8)
const local={spacing:2,stress:[...stress,...Array(12).fill(0)]}
const layer=slice(mesh,1,local)
assert.equal(layer.area,128)
assert.equal(layer.hatch.filter(([a])=>a[0]===30).length,8)
assert.equal(layer.hatch.filter(([a])=>a[0]===54).length,4)
assert.deepEqual(slice(mesh,1,{...local,stress:local.stress.map(x=>x/10)}),layer)
const vertical=slice(mesh,1,{...local,angle:90})
for(const [a,b] of vertical.hatch)assert.equal(a[0],b[0])
box(32,12,4)
const ring=slice(mesh,1,{...local,stress:[...local.stress,...stress]})
assert.equal(ring.area,112)
for(const [[x,y],[end]] of ring.hatch){
 if(y>12&&y<16)assert.ok(end<=32||x>=36)
}
