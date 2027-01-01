'use strict'
const assert = require('node:assert/strict')
const {build} = require('../../src/geometry/engine')
const {normalize, toWorld, toLocal} = require('../../src/geometry/scene')

const recipe = {kind:'sphere', radius:1, segments:12}
const scene = (...objects) => ({kind:'scene', active:0, objects})
const legacy = build(recipe)
assert.deepEqual(build(normalize(recipe)).vertices, legacy.vertices)
const parent = {recipe, rotation:[0,0,90], position:[4,0,0]}
const material = {color:'#cc3344', metallic:0, roughness:1}
const child = {recipe, parent:0, scale:[2,1,1], rotation:[90,90,0], position:[10,0,0], material}
const pair = scene(parent, child)
const close = (a,b) => a.forEach((v,i) => assert(Math.abs(v-b[i]) < 1e-10))
close(toWorld(pair,1,[1,2,3]), [7,12,-2])
close(toLocal(pair,1,[7,12,-2]), [1,2,3])

const mesh = build(pair)
const count = legacy.vertices.length, faceCount = legacy.triangles.length
assert.deepEqual(mesh.ranges[1], {start:count, count, faceStart:faceCount, faceCount})
close(mesh.vertices[count], toWorld(pair,1,legacy.vertices[0]))
assert.deepEqual(mesh.triangles[faceCount], legacy.triangles[0].map(i => i+count))
assert.deepEqual(mesh.faceObjects, [...Array(faceCount).fill(0), ...Array(faceCount).fill(1)])
assert.deepEqual(mesh.faceStyles.slice(faceCount), Array(faceCount).fill(material))

const hidden = {...parent, hidden:true}
const visible = build(scene(hidden, child, {recipe}))
assert.deepEqual(visible.ranges.slice(0,2), [null,null])
assert.deepEqual(visible.faceObjects, Array(faceCount).fill(2))
assert.throws(() => build(scene(hidden, child)), /visible/)

const curve = {recipe:{kind:'bezier', points:[[0,0,0],[2,4,0],[4,0,2]], segments:2}, position:[1,0,0]}
const path = build(scene(curve))
assert.deepEqual(path.lines, [[0,1],[1,2]])
assert.deepEqual(path.vertices[1], [3,2,0.5])
assert.equal(path.report, null)
assert.throws(() => build(scene(curve, parent)))

const many = Array.from({length:32}, (_,i) => ({recipe, position:[3*i,0,0]}))
assert.equal(build(scene(...many)).ranges.length, 32)
for (const invalid of [
  scene(), scene(...many, parent), {...pair, active:2}, scene({recipe:pair}),
  scene({...parent, parent:1}, child), scene({recipe, parent:5}),
  scene({recipe, scale:[0,1,1]}), scene({recipe, rotation:[0,Infinity,0]}),
  scene({recipe, material:{color:'red'}}), scene({recipe, material:{metallic:2}})
]) assert.throws(() => build(invalid), Error, JSON.stringify(invalid))

assert.throws(()=>require('../../src/geometry/engine').build({
 kind:'scene',objects:[{recipe:{kind:'loft',sections:[
  {z:0,profile:[[0,0],[1,0],[1,1],[0,1]]},
  {z:5,profile:[[0,0],[1,1],[0,1],[1,0]]}
 ]}}]
}),/objects\[0\].*sections\[1\].*edges 0→1 and 2→3/)
