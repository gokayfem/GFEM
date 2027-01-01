'use strict'
const assert=require('node:assert/strict')
const distance=require('../../src/mesh/surface-distance')
const project=require('../../src/mesh/surface-project')
assert.equal(globalThis.surfaceDistance,distance)
const vertices=[[0,0,0],[1,0,0],[1,1,0],[0,1,0]]
const square={vertices,faces:[[0,1,2],[0,2,3]]}
const quad={vertices,faces:[[0,1,2,3]]}
assert.deepEqual(distance(square,quad),{sampleMax:0,sampleRms:0,sampleCount:22})
const elevated={vertices:vertices.map(([x,y])=>[x,y,3]),faces:quad.faces}
const closest=project(square),queries=[]
assert.deepEqual(distance(square,elevated,p=>{
 queries.push(p)
 return closest(p)
}),{sampleMax:3,sampleRms:3,sampleCount:22})
assert.equal(queries.length,11)
assert.ok(queries.some(([x,y])=>x===.5&&y===.5))
assert.ok(queries.some(([x,y])=>x===2/3&&y===1/3))
// All points on the smaller triangle lie on the square. Only reverse
// sampling detects the missing half, and unused vertices must be ignored.
const half={vertices,faces:[[0,1,2]]}
const gap=distance(square,half)
assert.deepEqual(gap,distance(half,square))
assert.equal(gap.sampleCount,18)
assert.ok(Math.abs(gap.sampleMax-Math.SQRT1_2)<1e-12)
assert.ok(gap.sampleRms>0&&gap.sampleRms<gap.sampleMax)
console.log('Surface distance passed')
