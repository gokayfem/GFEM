'use strict'
const assert = require('node:assert/strict')
const {build} = require('../../src/geometry/engine')

function near(actual, expected) {
  assert(Math.abs(actual-expected) < 1e-10*Math.max(1, Math.abs(expected)),
    `Expected ${expected}, got ${actual}`)
}

function solid(recipe, dimensions, volume) {
  const mesh = build(recipe)
  const {report} = mesh
  assert(report.ok, report.errors.join(' '))
  assert.equal(report.components, 1)
  assert.equal(report.reversedComponents, 0)
  dimensions.forEach((d,i) => near(mesh.dimensions[i], d))
  near(report.volume, volume)
  return mesh
}

// L with a collinear rim point and explicit closure. Area 6, perimeter 14.
const rim = [[0,0],[2,0],[4,0],[4,1],[1,1],[1,3],[0,3],[0,0]]
for (const profile of [rim, rim.slice().reverse()]) {
  const prism = solid({kind:'extrude', profile, height:5}, [4,3,5], 30)
  near(prism.report.area, 2*6 + 14*5)
  assert.equal(prism.vertices.length, 14)
  assert.equal(prism.triangles.length, 24)
}

// Two square frusta with the middle section wound clockwise at the same seam.
const square = s => [[0,0],[s,0],[s,s],[0,s]]
const sections = [
  {z:-2, profile:square(4)},
  {z:1, profile:[[0,0],[0,2],[2,2],[2,0]]},
  {z:7, profile:square(1)}
]
solid({kind:'loft', sections}, [4,4,9], 3*(16+8+4)/3 + 6*(4+2+1)/3)

// Use the actual inscribed polygon area so the volume check detects a missing sector.
const segments = 16
const disk = r => segments*r*r*Math.sin(2*Math.PI/segments)/2
const revolve = profile => ({kind:'revolve', profile, segments})
const cylinder = solid(revolve([[0,0],[3,0],[3,5],[0,5],[0,2]]), [6,6,5], disk(3)*5)
assert.equal(cylinder.vertices.length, 2*segments+2)
assert.equal(cylinder.triangles.length, 4*segments)
solid(revolve([[1,0],[1,5],[3,5],[3,0]]), [6,6,5], (disk(3)-disk(1))*5)
solid(revolve([[0,0],[3,0],[0,5]]), [6,6,5], disk(3)*5/3)

const extrude = (profile, height=1) => build({kind:'extrude', profile, height})
assert.throws(() => extrude(rim, 0), /height/i)
assert.throws(() => extrude([[0,0],[1,0],[0,Infinity]]), /finite/i)
assert.throws(() => extrude([[0,0],[1,1],[0,1],[1,0]]), /self-intersect/i)
assert.throws(() => extrude([[0,0],[2,0],[1,0],[0,1]]), /overlap/i)
assert.throws(() => extrude([[0,0],[1,0],[0,0]]), /three points/i)

const loft = (...sections) => build({kind:'loft', sections})
assert.throws(() => loft(sections[0]), /two sections/i)
assert.throws(() => loft(sections[1], sections[0]), /increasing/i)
assert.throws(() => loft(sections[0], {z:1, profile:rim}), /equal point counts/i)
const base = {z:0, profile:square(10)}
assert.throws(() => loft(base, {z:10, profile:[[10,10],[0,10],[0,0],[10,0]]}), /self-intersect/i)
// Unequal rims pinch away from the midpoint.
assert.throws(() => loft(base, {z:10, profile:[[5,5],[0,5],[0,0],[5,0]]}), /self-intersect/i)
assert(loft(base, {z:10, profile:[[4,-2],[12,4],[6,12],[-2,6]]}).report.ok)
assert.throws(() => build(revolve([[-1,0],[1,0],[1,1]])), /radius/i)
assert.throws(() => build(revolve([[0,0],[2,0],[2,1]])), /axis/i)
assert.throws(() => build({...revolve(square(1)), segments:2}), /segments/i)
console.log('Geometry profile tests passed')
