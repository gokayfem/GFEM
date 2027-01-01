'use strict'
const assert=require('node:assert/strict')
const {repair}=require('../../src/print/repair')
const {check}=require('../../src/print/audit')
const vertices=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]]
const faces=[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]
const reverse=([a,b,c])=>[a,c,b]
const tetra={name:'tetra',vertices,faces}
const dirty={
 name:tetra.name,
 vertices:[...vertices,[0,-0,0],[2,0,0],[9,9,9]],
 faces:[[4,1,2],...faces.slice(1),[1,2,0],[0,1,4],[0,1,5]]
}
const before=structuredClone(dirty)
const result=repair(dirty)
assert.deepEqual(dirty,before)
assert.deepEqual(result.mesh,tetra)
assert.notEqual(result.mesh.vertices[0],vertices[0])
assert.notEqual(result.mesh.faces[1],faces[1])
assert.equal(result.changes.length,5)
assert.deepEqual(result.warnings,[])
assert.deepEqual(repair(result.mesh).changes,[])
assert.ok(check(result.mesh).ok)
assert.deepEqual(repair({...tetra,faces:faces.map(reverse)}).mesh,tetra)

const cavity=faces.map(t=>reverse(t).map(i=>i+4))
const nested={
 vertices:[...vertices,...vertices.map(p=>p.map(x=>.1+x*.1))],
 faces:[reverse(faces[0]),...faces.slice(1),reverse(cavity[0]),...cavity.slice(1)]
}
const pair=repair(nested)
assert.deepEqual(pair.mesh.faces,[...faces,...cavity])
assert.equal(check(pair.mesh).reversedComponents,1)
assert.ok(pair.warnings.length)
const open=repair({...tetra,faces:[reverse(faces[0]),faces[1],faces[2]]})
assert.equal(check(open.mesh).openEdges,3)
assert.equal(check(open.mesh).windingEdges,0)
assert.ok(open.warnings.length)
const fork=repair({vertices:[...vertices,[0,0,-1]],faces:[...faces,[0,1,4]]})
assert.deepEqual(fork.mesh.faces,[...faces,[0,1,4]])
assert.ok(fork.warnings.length)

for(const invalid of [null,{}, {vertices,faces:[]},{vertices,faces:[[0,0,0]]},
 {vertices,faces:[[0,1,4]]},{vertices,faces:[[0,,2]]},
 {vertices:[...vertices,[NaN,0,0]],faces},
 {vertices:new Array(100001),faces},{vertices,faces:new Array(200001)}])
 assert.throws(()=>repair(invalid))
