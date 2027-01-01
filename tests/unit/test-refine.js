'use strict'
const assert = require('node:assert/strict')
const {analyze} = require('../../src/mesh/surface-topology')
const refine = require('../../src/mesh/surface-refine')
assert.equal(globalThis.SurfaceRefine,refine)
const {split,allQuads} = refine
const square = {vertices:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],faces:[[0,1,2],[0,2,3]]}
const once = split(square,1)
assert.equal(once.vertices.length,5)
assert.equal(once.faces.length,4)
assert.deepEqual(once.vertices[4],[.5,.5,0])
assert.equal(square.vertices.length,4)
for (const h of [.8,.19]) {
  const out = split(square,h)
  const {area,euler,edges} = analyze(out)
  assert.equal(euler,1)
  assert.equal(area,1)
  for (const {a,b} of edges)
    assert.ok(Math.hypot(...out.vertices[a].map((x,i)=>x-out.vertices[b][i]))<=h)
}
const thin = {vertices:[[0,0,0],[1,0,0],[.2,2,0]],faces:[[0,1,2]]}
const two = split(thin,1.6)
assert.equal(two.faces.length,3)
assert.equal(analyze(two).area,1)
const mixed = {vertices:[...square.vertices,[2,0,0]],faces:[[0,1,2,3],[1,4,2]]}
const out = allQuads(mixed)
assert.equal(out.vertices.length,13)
assert.equal(out.faces.length,7)
assert.ok(out.faces.every(f=>f.length===4))
assert.equal(analyze(out).euler,1)
assert.ok(Math.abs(analyze(out).area-1.5)<1e-12)
const again = allQuads(out)
assert.deepEqual(again,out)
assert.notEqual(again.faces[0],out.faces[0])
assert.notEqual(again.vertices[0],out.vertices[0])
assert.throws(()=>split(mixed,1),/triangles/)
for (const h of [0,-1,NaN,Infinity]) assert.throws(()=>split(square,h),RangeError)
assert.throws(()=>split(square,.001),/30000/)
console.log('Surface refinement passed')
