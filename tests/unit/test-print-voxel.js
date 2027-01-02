'use strict'
const assert=require('node:assert/strict')
const {surface}=require('../../src/print/voxel')
const audit=require('../../src/print/audit')
const intersections=require('../../src/print/intersections')
assert.equal(globalThis.PrintVoxel.surface,surface)

function verify(grid,pitch=1){
 const original=grid.density.slice()
 const mesh=surface(grid,.5,pitch)
 assert.deepEqual(grid.density,original)
 assert.ok(mesh.name)
 const report=audit.check(mesh)
 assert.ok(report.ok,report.errors.join(' '))
 assert.equal(report.components,1)
 assert.ok(report.volume>0)
 const contacts=intersections.check(mesh)
 assert.ok(contacts.complete,contacts.warning)
 assert.equal(contacts.pairs,0)
 return report.dimensions
}

// A detached low-index cell loses to the two threshold ties along x.
const line={nx:4,ny:1,nz:1,density:new Float64Array([1,.49,.5,.5])}
assert.deepEqual(verify(line,2.5),[5,2.5,2.5])
const corner={nx:2,ny:2,nz:2,density:[1,0,0,0,0,0,0,1]}
assert.deepEqual(verify(corner),[1,1,1])

// A solid base keeps both checkerboard diagonals connected from below.
const checker={nx:3,ny:3,nz:2,density:[...Array(9).fill(1),1,0,1,0,1,0,1,0,1]}
assert.deepEqual(verify(checker),[3,3,2])
const hollow={nx:3,ny:3,nz:3,density:Array(27).fill(1)}
const full=surface(hollow)
hollow.density[13]=0
assert.deepEqual(surface(hollow),full)
assert.deepEqual(verify(hollow),[3,3,3])

// Exercise the teaching grid without running a topology solve.
const grid={nx:10,ny:5,nz:5,density:Array.from({length:250},(_,i)=>i%10===0||Math.floor(i/10)===12?1:0)}
assert.deepEqual(verify(grid,4),[40,20,20])
assert.throws(()=>surface({...line,density:[0,0,0,0]}),/no material/)
assert.throws(()=>surface({...line,density:[1,1,NaN,0]}),/density/)
assert.throws(()=>surface({...line,nx:5}),/grid/)
assert.throws(()=>surface(line,NaN),/threshold/)
assert.throws(()=>surface(line,.5,0),/pitch/)

// The reconstructed cantilever keeps both through openings and the load envelope.
const solved=require('../../src/print/topology').optimize({fraction:.25,iterations:22})
const raw=surface(solved,.5,6),smooth=surface(solved,.5,6,true)
assert.equal(smooth.reconstructed,true)
assert.ok(smooth.faces.length>raw.faces.length)
for(const mesh of [raw,smooth])assert.equal(mesh.vertices.length-mesh.faces.length/2,-2)
const report=audit.check(smooth),contacts=intersections.check(smooth)
assert.ok(report.ok,report.errors.join(' '))
assert.equal(report.components,1)
assert.deepEqual(report.dimensions,[60,30,30])
assert.ok(contacts.complete)
assert.equal(contacts.pairs,0)
assert.deepEqual(surface(line,1,1,true),{...surface(line,1),reconstructed:false})
