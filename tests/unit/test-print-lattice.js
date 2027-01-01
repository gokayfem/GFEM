'use strict'
const assert=require('node:assert/strict')
const {make}=require('../../src/print/lattice')
const audit=require('../../src/print/audit')
const intersections=require('../../src/print/intersections')
assert.equal(globalThis.PrintLattice.make,make)

function verify(mesh,pitch,wall,openingArea){
 const report=audit.check(mesh)
 assert.ok(report.ok,report.errors.join(', '))
 assert.equal(report.components,1)
 const width=8*pitch+wall,height=4*pitch+wall
 assert.deepEqual(report.dimensions,[width,height,3])
 assert.ok(Math.abs(report.volume-3*(width*height-openingArea))<1e-7)
 // A closed triangulation with 32 through-holes has Euler characteristic -62.
 assert.equal(mesh.vertices.length-mesh.faces.length/2,2-2*32)
 const contacts=intersections.check(mesh)
 assert.ok(contacts.complete,contacts.warning)
 assert.equal(contacts.pairs,0)
}
for(const [pitch,wall] of [[4,2],[16,.5]]){
 const mesh=make({pitch,wall})
 verify(mesh,pitch,wall,32*(pitch-wall)**2)
 assert.deepEqual(make({pitch,wall,stress:[0,0]}),mesh)
}
const stress=new Float32Array([0,0,0,0,20,20,20,20])
const graded=make({pitch:8,wall:1,stress})
verify(graded,8,1,16*(7**2+3.5**2))
assert.deepEqual(make({stress:[0,-2]}),graded)
const onBottom=graded.vertices.filter(([,,z])=>z===0)
assert.ok(onBottom.some(([x,y])=>x===1&&y===1))
assert.ok(onBottom.some(([x,y])=>x===34.75&&y===2.75))
for(const pitch of [3,17,NaN])assert.throws(()=>make({pitch}),RangeError)
for(const wall of [.4,2.1,Infinity])assert.throws(()=>make({wall}),RangeError)
for(const stress of ['1',[NaN],[Infinity]])assert.throws(()=>make({stress}),TypeError)
console.log('Print lattice checks passed')
