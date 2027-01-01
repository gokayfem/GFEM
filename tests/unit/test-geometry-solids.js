'use strict'
const assert = require('node:assert/strict')
const {build} = require('../../src/geometry/engine')

const center = [7,-4,11]
const segments = 64
function solid(recipe, dimensions, volume) {
  const mesh = build({...recipe, center, segments})
  const {report} = mesh
  assert(report.ok, report.errors.join(' '))
  assert.equal(report.components, 1)
  assert.equal(report.reversedComponents, 0)
  assert.deepEqual(mesh.dimensions, dimensions)
  // Inscribed facets at 64 segments lose less than 0.5% of the smooth volume.
  assert(Math.abs(report.volume / volume - 1) < 0.005,
    `${recipe.kind} volume ${report.volume}, expected about ${volume}`)
  return mesh
}

for (const innerRadius of [0,2]) {
  const recipe = innerRadius ? {kind:'sleeve', innerRadius} : {kind:'cylinder'}
  const area = 5**2 - innerRadius**2
  const {vertices,triangles} = solid({...recipe, radius:5, height:8},
    [10,10,8], Math.PI*area*8)
  // Signed projected areas check both end orientations and the open bore.
  for (const sign of [-1,1]) {
    const z = center[2] + sign*4
    let twiceArea = 0
    for (const face of triangles) {
      const [a,b,c] = face.map(i => vertices[i])
      if (a[2] === z && b[2] === z && c[2] === z)
        twiceArea += (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0])
    }
    const expected = sign*segments*Math.sin(2*Math.PI/segments)*area
    assert(Math.abs(twiceArea - expected) < 1e-9)
  }
}

for (const radii of [[3,3,3],[2,3,5]]) {
  const [a,b,c] = radii
  const recipe = a === c ? {kind:'sphere', radius:a} : {kind:'ellipsoid', radii}
  const {vertices} = solid(recipe, [2*a,2*b,2*c], 4*Math.PI*a*b*c/3)
  for (const sign of [-1,1]) {
    const poles = vertices.filter(p => p[2] === center[2]+sign*c)
    assert.deepEqual(poles, [[center[0], center[1], center[2]+sign*c]])
  }
}

const cylinder = {kind:'cylinder', radius:3, height:5}
assert.throws(() => build({...cylinder, height:0}), /height/i)
assert.throws(() => build({...cylinder, segments:7}), /segments/i)
assert.throws(() => build({...cylinder, center:[1,2,NaN]}), /center/i)
for (const innerRadius of [0,3,4])
  assert.throws(() => build({...cylinder, kind:'sleeve', innerRadius}), /innerRadius/i)
assert.throws(() => build({kind:'sphere', radius:-1}), /radius/i)
for (const radii of [[1,2],[1,0,3],[Infinity,2,3]])
  assert.throws(() => build({kind:'ellipsoid', radii}), /radii/i)

console.log('Geometry solids passed')
