'use strict'
const assert = require('node:assert/strict')
const sampler = require('../../src/geometry/implicit')
const {build} = require('../../src/geometry/engine')

function implicit(shapes, resolution = 12) {
  return build({kind: 'implicit', resolution, shapes})
}

function closed(shapes, genus = 0) {
  const {vertices, triangles, report} = implicit(shapes)
  assert.equal(report.ok, true, report.errors.join(', '))
  assert.equal(report.components, 1)
  assert.equal(report.openEdges, 0)
  assert.equal(report.nonManifold, 0)
  assert.equal(report.nonManifoldVertices, 0)
  assert.equal(report.windingEdges, 0)
  assert.equal(report.reversedComponents, 0)
  // Every edge belongs to two triangles, so Euler's V - E + F reduces to V - F/2.
  assert.equal(vertices.length - triangles.length / 2, 2 - 2 * genus)
  return report.volume
}

const box = {type: 'box', radii: [3, 3, 3]}
const bore = {type: 'capsule', a: [0, 0, -4], b: [0, 0, 4], radius: 1}
const torus = {type: 'torus', radius: 3, tube: 1}
const ball = {type: 'ellipsoid', radii: [2, 2, 2]}
const offset = {...ball, center: [2, 0, 0]}

assert(Math.abs(closed([torus], 1) - 6 * Math.PI ** 2) < 6)
const removed = closed([box]) - closed([box, {...bore, op: 'subtract'}], 1)
assert(Math.abs(removed - 6 * Math.PI) < 2)

// The box sets spacing to 0.5 at resolution 12. Compare full widths, including
// the diameter of a diagonal capsule whose axis-aligned bounds are much wider.
const thinCuts = [
  {...bore, a: [-3, -3, -3], b: [3, 3, 3], radius: 0.125},
  {...torus, radius: 2, tube: 0.125},
  {...box, radii: [2, 0.125, 2]},
  {...ball, radii: [0.125, 2, 2]}
].map(shape => ({...shape, op: 'subtract'}))
const recipe = {kind: 'implicit', shapes: [box, ...thinCuts]}
const {warnings} = sampler.build({...recipe, resolution: 12})
assert.equal(warnings.length, thinCuts.length)
thinCuts.forEach(({type}, i) => assert(warnings[i].includes(`shape ${i+2} (${type})`)))
assert.deepEqual(sampler.build({...recipe, resolution: 24}).warnings, [])

const single = closed([ball])
const union = closed([ball, offset])
const intersection = closed([ball, {...offset, op: 'intersect'}])
assert(intersection > 0 && intersection < single && single < union)
assert(Math.abs(union + intersection - 2 * single) < 2)
assert(closed([ball, {...offset, blend: 1.5}]) > union)

for (const resolution of [11, 12.5, 61])
  assert.throws(() => implicit([box], resolution), /resolution/)
for (const [shapes, error] of [
  [[], /1 to 64/],
  [Array(65).fill(box), /1 to 64/],
  [[{type: 'unknown'}], /primitive/],
  [[{...box, op: 'subtract'}], /union first/],
  [[box, {...ball, op: 'xor'}], /union first/],
  [[box, {...ball, blend: -1}], /blend/],
  [[{...ball, center: [0, NaN, 0]}], /center/],
  [[{...box, radii: [1, 0, 1]}], /half extent/],
  [[{...torus, tube: 3}], /tube/],
  [[{...bore, b: [0, 1]}], /capsule end/],
  [[ball, {...ball, op: 'subtract'}], /Empty implicit surface/]
]) assert.throws(() => implicit(shapes), error)

console.log('Implicit geometry topology, operations and validation passed')
