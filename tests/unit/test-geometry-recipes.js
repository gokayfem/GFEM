'use strict'
const assert = require('node:assert/strict')
const {build, kinds} = require('../../src/geometry/engine')
require('../../web/ui/geometry-examples')
const examples = globalThis.GFEMGeometryExamples

async function test() {
  const {validCall} = await import('../../tools/agent/tools.mjs')
  const accepts = recipe => validCall('stage_geometry', {recipe})
  assert.deepEqual(new Set(Object.values(examples).map(r => r.kind)), new Set(kinds))
  assert.equal(examples.bird.kind, 'implicit')
  for (const [name, recipe] of Object.entries(examples)) {
    assert(accepts(recipe), name)
    const mesh = build(recipe)
    if (['bezier','spline'].includes(recipe.kind)) {
      assert.equal(mesh.lines.length, recipe.segments, name)
      assert.equal(mesh.vertices.length, recipe.segments+1, name)
      assert.equal(mesh.report, null, name)
    } else {
      assert(mesh.report.ok, name + ' ' + mesh.report.errors.join(' '))
      assert(mesh.report.volume > 0, name)
    }
  }

  assert(!validCall('stage_geometry', {}))
  assert(!validCall('stage_geometry', {recipe:examples.sphere, apply:true}))
  for (const recipe of [
    null, {kind:'unknown'}, {kind:'cylinder', radius:1},
    {...examples.sphere, radius:0}, {...examples.sphere, segments:8.5},
    {...examples.sphere, extra:true}, {...examples.ellipsoid, radii:[1,2]},
    {...examples.sweep, curve:'unknown'}, {...examples.loft, sections:[examples.loft.sections[0]]},
    {...examples.implicit, shapes:[{type:'capsule', radius:1}]},
    {...examples.mesh, triangles:[[0,1,-1]]}, {...examples.mesh, triangles:[[0,1,2,3]]}
  ]) assert(!accepts(recipe), JSON.stringify(recipe))

  // A custom tetrahedron checks zero-based connectivity and volume in mm³.
  const tetra = {
    kind:'mesh', vertices:[[0,0,0],[2,0,0],[0,3,0],[0,0,4]],
    triangles:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]
  }
  assert(accepts(tetra))
  const mesh = build(tetra)
  assert.deepEqual(mesh.dimensions, [2,3,4])
  assert.equal(mesh.report.volume, 4)
  assert(mesh.report.ok)
  for (const face of [[0,1,4],[0,1,1],[0,1,1.5]])
    assert.throws(() => build({...tetra, triangles:[face]}), /indices/)
  assert.throws(() => build({...tetra, vertices:[[NaN,0,0], ...tetra.vertices.slice(1)]}), /finite/)
  console.log('Geometry recipes passed')
}

test().catch(error => {
  console.error(error)
  process.exitCode = 1
})
