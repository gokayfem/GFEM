'use strict'
const assert = require('node:assert/strict')
const {build} = require('../../src/geometry/volume')
const P = require('../../src/project/project')

const vertices = [[0,0,0],[4,0,0],[4,2,0],[0,2,0],[0,0,1],[4,0,1],[4,2,1],[0,2,1]]
const triangles = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]
  .flatMap(([a,b,c,d]) => [[a,b,c],[a,c,d]])
const mesh = {vertices, triangles}
const model = build(mesh, 4)
assert.equal(model.nodes.length, 30)
assert.equal(model.elements.length, 8)
for (const element of model.elements) {
  assert.equal(element.type, 'Hex8')
  assert.equal(new Set(element.nodes).size, 8)
}
assert.deepEqual(model.elements[0].nodes.map(i => model.nodes[i]),
  vertices.map(([x,y,z]) => [x/4,y/2,z]))
for (const [axis, length] of [4,2,1].entries()) {
  for (const side of ['min','max']) {
    const faces = model.groups['XYZ'[axis] + side]
    assert.equal(faces.length, 8/length)
    for (const face of faces) {
      assert.equal(face.length, 4)
      for (const i of face) assert.equal(model.nodes[i][axis], side === 'min' ? 0 : length)
    }
  }
}
assert.deepEqual(model.props, {E:210000, nu:0.3, rho:7.85e-9})
const project = P.empty('Studio')
const study = P.addModel(project, model)
P.validate(project)
assert.deepEqual(P.resolve(project, study).model.props, model.props)

for (const n of [3,4.5,49]) assert.throws(() => build(mesh, n), /divisions/)
assert.throws(() => build({vertices, triangles:triangles.slice(1)}, 4), /closed/)
assert.throws(() => build({vertices, triangles:triangles.map(t => [...t].reverse())}, 4), /outward/)
assert.throws(() => build(mesh, 48), /10,000 Hex8/)

const overlap = {
  vertices:vertices.concat(vertices.map(([x,y,z])=>[x+1,y+.25,z+.5])),
  triangles:triangles.concat(triangles.map(t=>t.map(i=>i+8)))
}
assert.throws(() => build(overlap, 8), /intersecting surfaces/)
