'use strict'
const assert = require('node:assert/strict')
const {build} = require('../../src/geometry/engine')

const points = [[0,0,0],[2,4,0],[4,0,2]]
const bezier = build({kind:'bezier', points, segments:2})
assert.deepEqual(bezier.vertices, [points[0],[2,2,0.5],points[2]])
assert.deepEqual(bezier.lines, [[0,1],[1,2]])
assert.deepEqual(bezier.triangles, [])
assert.equal(bezier.report, null)

// Uneven subdivision must preserve the shared knot between spans.
const spline = build({kind:'spline', points, segments:5})
assert.equal(spline.vertices.length, 6)
assert.deepEqual(spline.vertices.slice(0,3), [points[0],[0.875,2.25,-0.125],points[1]])
assert.deepEqual(spline.vertices[5], points[2])
assert.deepEqual(spline.lines, [[0,1],[1,2],[2,3],[3,4],[4,5]])

const square = [[-1,-1],[1,-1],[1,1],[-1,1]]
const sweep = options => build({kind:'sweep', points:[[0,0,0],[3,4,0]], profile:square, ...options})
function checkSolid(mesh) {
  assert(mesh.report.ok, mesh.report.errors.join(' '))
  assert.equal(mesh.report.components, 1)
  assert.equal(mesh.report.reversedComponents, 0)
}

// A 2 x 2 section swept along a 3-4-5 diagonal has two caps and four walls.
for (const profile of [square, [...square,square[0]].reverse()]) {
  const mesh = sweep({profile})
  checkSolid(mesh)
  assert.equal(mesh.vertices.length, 8)
  assert.equal(mesh.triangles.length, 12)
  assert(Math.abs(mesh.report.volume-20) < 1e-10)
  assert(Math.abs(mesh.report.area-48) < 1e-10)
}

// The transported rings must stay centered on the sampled spatial curve.
for (const curve of ['bezier','spline']) {
  const path = {points:[[0,0,0],[8,0,0],[16,4,2],[20,12,4]], segments:12}
  const centers = build({...path, kind:curve}).vertices
  const mesh = sweep({...path, curve})
  checkSolid(mesh)
  assert.equal(mesh.vertices.length, 4*centers.length)
  centers.forEach((center,i) => {
    const ring = mesh.vertices.slice(4*i,4*i+4)
    center.forEach((x,k) => assert(Math.abs(ring.reduce((s,p)=>s+p[k],0)/4-x) < 1e-10))
  })
}

assert.throws(() => build({kind:'bezier', points:[[0,0,0]]}), /path points/i)
assert.throws(() => build({kind:'spline', points:[[0,0,0],[1,Infinity,0]]}), /finite/i)
assert.throws(() => build({kind:'spline', points, segments:1}), /span/i)
assert.throws(() => build({kind:'bezier', points, segments:0}), /segments/i)
assert.throws(() => sweep({curve:'unknown'}), /curve/i)
assert.throws(() => sweep({points:[points[0],points[0],points[1]]}), /coincident/i)
assert.throws(() => sweep({points:[points[0],points[1],points[0]]}), /revers/i)
assert.throws(() => sweep({profile:[[0,0],[1,1],[0,1],[1,0]]}), /self-intersect/i)
console.log('Geometry curve and sweep tests passed')
