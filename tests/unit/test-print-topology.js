'use strict'
const assert=require('node:assert/strict')
const api=require('../../src/print/topology')
assert.equal(globalThis.PrintTopology,api)
const {optimize}=api
for(const fraction of [0,.14,1.1,NaN,Infinity,'0.4'])
 assert.throws(()=>optimize({fraction}),RangeError)
for(const iterations of [0,1.5,41,Infinity,'3'])
 assert.throws(()=>optimize({iterations}),RangeError)

const {nx,ny,nz,density,history}=optimize({fraction:.4,iterations:4})
assert.deepEqual([nx,ny,nz],[10,5,5])
assert.equal(history.length,5)
assert.ok(history.every(v=>Number.isFinite(v)&&v>0))
assert.ok(history.at(-1)<history[0])
assert.equal(density.length,nx*ny*nz)
assert.ok(density.every(v=>v>0&&v<=1))
assert.ok(Math.abs(density.reduce((a,b)=>a+b,0)/density.length-.4)<1e-8)
const at=(x,y,z)=>density[x+nx*(y+ny*z)]
assert.equal(at(nx-1,2,2),1)
for(let y=0;y<ny;y++)for(let z=0;z<nz;z++){
 assert.equal(at(0,y,z),1)
 for(let x=1;x<nx;x++){
  assert.ok(Math.abs(at(x,y,z)-at(x,ny-1-y,z))<1e-7)
  assert.ok(Math.abs(at(x,y,z)-at(x,y,nz-1-z))<1e-7)
 }
}

const full=optimize({fraction:1,iterations:1})
assert.ok(full.density.every(v=>v===1))
assert.equal(full.history[0],full.history[1])
assert.ok(full.history[0]<history.at(-1))

const fine=optimize({fraction:.28,iterations:1,fine:true})
assert.deepEqual([fine.nx,fine.ny,fine.nz],[18,9,9])
assert.equal(fine.density.length,1458)
assert.equal(fine.density[17+18*(4+9*4)],1)
assert.ok(fine.history[1]<fine.history[0])
assert.ok(Math.abs(fine.density.reduce((a,b)=>a+b,0)/1458-.28)<1e-8)
