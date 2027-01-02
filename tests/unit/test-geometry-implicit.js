'use strict'
const assert = require('node:assert/strict')
const sampler = require('../../src/geometry/implicit')
const {build} = require('../../src/geometry/engine')
const crossings = require('../../src/print/intersections')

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

// Sharp edges and corners survive sampling. A 20.6 x 14.2 x 10.6 mm block has
// 3100.712 mm^3 and 1322.24 mm^2, and each corner lies on its box.
const block = {type: 'box', radii: [10.3, 7.1, 5.3]}
const solid = implicit([block], 20)
assert.equal(solid.report.ok, true, solid.report.errors.join(', '))
assert(Math.abs(solid.report.volume - 3100.712) < 1, 'volume ' + solid.report.volume)
assert(Math.abs(solid.report.area - 1322.24) < 1, 'area ' + solid.report.area)
for (let i = 0; i < 8; i++) {
  const corner = block.radii.map((r, k) => i >> k & 1 ? r : -r)
  assert(solid.vertices.some(p => Math.hypot(...p.map((x, k) => x - corner[k])) < 0.05))
}
// Shading stays split across a crease, also after a scene transform.
function axisAligned(mesh) {
  const all = mesh.cornerNormals.flat()
  const aligned = all.filter(n => Math.max(...n.map(Math.abs)) > 0.99)
  assert(all.length && aligned.length > 0.95*all.length, aligned.length + ' of ' + all.length)
}
axisAligned(solid)
const turned = build({kind: 'scene', objects: [
  {recipe: {kind: 'cylinder', radius: 1, height: 2, center: [40, 0, 0]}},
  {recipe: {kind: 'implicit', resolution: 12, shapes: [block]}, rotation: [0, 0, 90]}
]})
axisAligned(turned)
turned.cornerNormals.forEach((_, f) => assert.equal(turned.faceObjects[f], 1))

// A smooth bore can turn through more than the crease threshold in a
// single cell. Every face must track the field on all three corners, or
// the display and GLB exporter fall back to unrelated facet normals.
require('../../web/ui/geometry-examples')
const {implicit: link, bird} = globalThis.GFEMGeometryExamples
function checkSmooth(recipe, genus, inBlend) {
  const {vertices, triangles, gradients, cornerNormals, report} = build(recipe)
  assert.equal(report.ok, true, report.errors.join(', '))
  assert.equal(report.components, 1)
  assert.equal(vertices.length - triangles.length/2, 2 - 2*genus)
  if (inBlend) axisAligned({cornerNormals})
  else assert.equal(cornerNormals.length, 0)
  const contacts = crossings.check({vertices, faces: triangles})
  assert(contacts.complete && !contacts.pairs)
  const unit = v => { const length = Math.hypot(...v); return v.map(x => x/length) }
  const normals = gradients.map(unit)
  let tested = 0
  for (const [face,t] of triangles.entries()) {
    if (inBlend && !t.every(i => inBlend(vertices[i]))) continue
    tested++
    assert(!cornerNormals[face])
    const [a,b,c] = t.map(i => vertices[i])
    const [x,y,z] = b.map((v,i) => v-a[i]), [u,v,w] = c.map((n,i) => n-a[i])
    const [nx,ny,nz] = unit([y*w-z*v, z*u-x*w, x*v-y*u])
    for (const i of t) {
      const [gx,gy,gz] = normals[i]
      assert(nx*gx+ny*gy+nz*gz > 0.9, 'fold or false crease at '+i)
    }
  }
  assert(tested > 0)
}
checkSmooth(link, 2)
checkSmooth({...link, resolution: 12}, 2)
checkSmooth(bird, 0)
// A sharp block should not cause false creases around a smooth cut.
checkSmooth({kind: 'implicit', resolution: 32, shapes: [
  {type: 'box', radii: [30,24,10]},
  {type: 'capsule', a: [0,0,-16], b: [0,0,16], op: 'subtract', radius: 10, blend: 2}
]}, 1, ([x,y]) => Math.hypot(x,y) < 16)

// Restored creases must not fold the surface through itself.
const crowded = implicit([
  {type: 'ellipsoid', center: [2.86, 2.25, 5.21], radii: [7.27, 10.68, 4.4]},
  {type: 'capsule', op: 'subtract', a: [-3.26, -2.48, -5.03], b: [-5.01, -10.09, -5.03], radius: 2.75},
  {type: 'capsule', a: [5.81, -4.51, -5.26], b: [10.93, 9.55, 11.56], radius: 3.34},
  {type: 'box', op: 'subtract', blend: 1.75, center: [-3.92, -2.42, -0.17], radii: [4.95, 5.37, 6.11]}
])
for (const {vertices, triangles} of [solid, crowded])
  assert.equal(crossings.check({vertices, faces: triangles}).pairs, 0)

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
