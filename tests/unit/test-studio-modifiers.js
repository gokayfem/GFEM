'use strict'
const assert = require('node:assert/strict')
const {build} = require('../../src/geometry/engine')

const square = [[0,0],[4,0],[4,4],[0,4]]
const sheet = {kind:'mesh', vertices:square.map(p => [...p,0]), triangles:[[0,1,2],[0,2,3]]}
const cube = {kind:'extrude', profile:square, height:4}
const sphere = {kind:'sphere', radius:2, segments:12}
const run = (recipe,...modifiers) => build({kind:'scene',active:0,objects:[{recipe,modifiers}]})
function solid(mesh, components=1) {
  const {report,vertices,triangles} = mesh
  assert(report.ok, report.errors.join(' '))
  assert.equal(report.components, components)
  assert.equal(report.reversedComponents, 0)
  // Each test solid is genus zero with two faces per edge.
  assert.equal(vertices.length - triangles.length/2, 2*components)
  return mesh
}

const original = structuredClone(sheet)
for (const thickness of [-2,2]) {
  const plate = solid(run(sheet,{type:'solidify',thickness}))
  assert.equal(plate.triangles.length,12)
  assert.equal(plate.report.volume,32)
}
assert.deepEqual(sheet,original)

// Reflect the whole array about x = -4. Reversing the stack changes its span.
const copies = solid(run(cube,{type:'array',count:3,offset:[10,0,0]},
  {type:'mirror',axis:'X',offset:-4}),6)
assert.deepEqual(copies.dimensions,[56,4,4])
assert.equal(copies.report.volume,384)

const base = build(sphere)
const smooth = solid(run(sphere,{type:'smooth',iterations:2,strength:0.25}))
assert.deepEqual(smooth.triangles,base.triangles)
assert(smooth.report.volume < base.report.volume)
assert.deepEqual(run(sphere,{type:'smooth',strength:0},{type:'mirror',enabled:false}).vertices,base.vertices)

const refined = solid(run(sphere,{type:'subdivision',iterations:2}))
assert.equal(refined.triangles.length,base.triangles.length*6*4)
assert.deepEqual(run(sheet,{type:'subdivision',iterations:1}).vertices[0],[0.5,0.5,0])
const beveled = solid(run(cube,{type:'bevel',width:0.25}))
assert.equal(beveled.vertices.length,24)
assert(beveled.report.volume > 60 && beveled.report.volume < 64)
const reduced = solid(run(sphere,{type:'decimate',ratio:0.5}))
assert.equal(reduced.triangles.length,base.triangles.length/2)
const remeshed = solid(run(sphere,{type:'remesh',resolution:12}))
assert(remeshed.triangles.length > base.triangles.length)
assert(Math.abs(remeshed.report.volume/base.report.volume-1) < 0.15)

// Imported but unreferenced vertices must not consume the resolution budget.
const modifier = {type:'remesh',resolution:8}
const block = build(cube)
const stray = {kind:'mesh',vertices:[...block.vertices,[1e5,1e5,1e5]],triangles:block.triangles}
const clean = run(cube,modifier), fitted = solid(run(stray,modifier))
assert.deepEqual(fitted.vertices,clean.vertices)
assert.deepEqual(fitted.triangles,clean.triangles)

// A one-millimetre grid misses both thin slivers. Each facing wall
// still has three crossings on one grid edge, with opposite inside ends.
function slabs(ranges) {
  const objects = ranges.map(([a,b]) => ({
    recipe:{kind:'extrude',profile:[[a,0],[b,0],[b,8],[a,8]],height:8}
  }))
  const {vertices,triangles} = build({kind:'scene',objects})
  return {kind:'mesh',vertices,triangles}
}
const walls = solid(run(slabs([[0,3.1],[4.9,8]]),modifier),2)
const layered = slabs([[0,3.1],[3.2,3.4],[4.6,4.8],[4.9,8]])
for (const triangles of [layered.triangles,layered.triangles.slice().reverse()]) {
  const sampled = solid(run({...layered,triangles},modifier),2)
  assert.deepEqual(sampled.vertices,walls.vertices)
  assert.deepEqual(sampled.triangles,walls.triangles)
}

for (const modifier of [
  {type:'mirror',axis:'W'}, {type:'array',count:120000,offset:[1,0,0]},
  {type:'smooth',strength:1.1}, {type:'subdivision',iterations:1.5},
  {type:'solidify',thickness:0}, {type:'bevel',width:-1},
  {type:'decimate',ratio:-0.1}, {type:'remesh',resolution:49}, {type:'unknown'}
]) assert.throws(() => run(sphere,modifier), Error, JSON.stringify(modifier))
assert.throws(() => run(sheet,{type:'remesh',resolution:8}), /thickness/)
