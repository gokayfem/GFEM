'use strict'
const assert = require('node:assert/strict')
const pair = require('../../src/mesh/surface-pair')
const {analyze} = require('../../src/mesh/surface-topology')
const remesh = require('../../src/mesh/surface')

// The two sides of a thin tetrahedron each look like an excellent quad in
// isolation. Pairing both sides would leave two faces with the same vertices.
const shell = {
  vertices:[[0,0,0],[1,0,0],[1,1,0],[0,1,.1]],
  faces:[[0,1,2],[0,2,3],[0,3,1],[1,3,2]]
}
for (const faces of [shell.faces,shell.faces.slice().reverse()]) {
  const mesh = {...shell,faces}
  assert.deepEqual(pair(mesh,analyze(mesh).field).faces,faces)
}
// The same warped pair without the opposing diagonal remains eligible.
const sheet = {...shell,faces:shell.faces.slice(0,2)}
assert.equal(pair(sheet,analyze(sheet).field).faces.length,1)

for (const mode of ['mixed','quad']) {
  const out = remesh(shell,{length:2,mode,preserveShape:true})
  const {components,euler,edges} = analyze(out)
  assert.equal(components,1)
  assert.equal(euler,2)
  assert(edges.every(e=>e.faces.length===2))
  assert(out.quality.every(q=>q>0))
  if (mode==='quad') assert(out.faces.every(f=>f.length===4))
}

// Two warped patches meet on edge 0-1. A mean quad normal rotates the
// apparent bend by roughly 6 degrees on each side that gets paired.
for (const [angle,crease,feature,count] of [
  [-47,45,true,0],  // pairing either side would erase a crease
  [42,45,false,0],  // pairing either side would add a crease
  [12,20,false,1],  // either side alone is safe, pairing both is not
  [0,20,false,2]
]) {
  const t = angle*Math.PI/180, c = Math.cos(t), s = Math.sin(t)
  const mesh = {
    vertices:[[0,0,0],[1,0,0],[1,1,0],[0,1,.2],[0,-c,s],[1,-c+.2*s,s+.2*c]],
    faces:[[0,1,2],[0,2,3],[1,0,4],[1,4,5]]
  }
  const ridge = topology=>topology.edges.find(e=>e.a+e.b===1).feature
  const original = analyze(mesh,crease)
  assert.equal(ridge(original),feature)
  const out = pair(mesh,original.field,crease)
  assert.equal(ridge(analyze(out,crease)),feature)
  assert.equal(out.faces.filter(f=>f.length===4).length,count)
}
console.log('Surface pairing preserves thin shells and neighboring crease classifications.')
