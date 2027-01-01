'use strict'
const assert = require('node:assert/strict')
const pair = require('../../src/mesh/surface-pair')
const {analyze} = require('../../src/mesh/surface-topology')
assert.equal(globalThis.pairQuads,pair)
const square = {vertices:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],faces:[[0,1,2],[0,2,3]]}
const x = new Float64Array(square.vertices.flatMap(()=>[1,0,0]))
const result = pair(square,x)
assert.deepEqual(result.faces,[[2,3,0,1]])
assert.equal(analyze(result).area,1)
assert.equal(square.faces.length,2)
const raised = z=>({...square,vertices:[...square.vertices.slice(0,3),[0,1,z]]})
assert.equal(pair(raised(.1),x).faces.length,1)
assert.equal(pair(raised(.1),x,3).faces.length,2)
assert.equal(pair(raised(.5),x,180).faces.length,2)
const concave = {...square,vertices:[[.6,.6,0],...square.vertices.slice(1)]}
assert.equal(pair(concave,x).faces.length,2)

// Two congruent rhombi compete for the middle triangle.
const h = Math.sqrt(3)/2
const strip = {vertices:[[0,0,0],[1,0,0],[.5,h,0],[.5,-h,0],[1.5,h,0]],
               faces:[[0,1,2],[1,0,3],[2,1,4]]}
function leftover(u) {
  const out = pair(strip,strip.vertices.flatMap(()=>u))
  assert.equal(out.faces.length,2)
  assert.equal(analyze(out).euler,1)
  return out.faces.find(f=>f.length===3)
}
assert.deepEqual(leftover([1,0,0]),strip.faces[1])
assert.deepEqual(leftover([0,-1,0]),strip.faces[1])
assert.deepEqual(leftover([-.5,h,0]),strip.faces[2])
console.log('Surface quad pairing passed')
