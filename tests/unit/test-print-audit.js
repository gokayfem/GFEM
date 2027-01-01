'use strict'
const assert=require('node:assert/strict')
const {check}=require('../../src/print/audit')
const vertices=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]]
const faces=[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]
const reverse=t=>t.slice().reverse()
const tetra=check({vertices,faces})
assert.equal(tetra.ok,true)
assert.equal(tetra.components,1)
assert.deepEqual(tetra.badFaces,[])
assert.deepEqual(tetra.dimensions,[1,1,1])
assert.equal(tetra.volume,1/6)
assert.ok(Math.abs(tetra.area-(3+Math.sqrt(3))/2)<1e-12)
assert.deepEqual(check({vertices:vertices.map(p=>p.map(x=>x+1e12)),faces}),tetra)

function reject(mesh){
 const result=check(mesh)
 assert.equal(result.ok,false)
 assert.ok(result.errors.length)
 assert.ok([result.area,result.volume,...result.dimensions].every(Number.isFinite))
 return result
}
reject(null)
reject({vertices,faces:[]})
for(const invalid of [[-1,1,2],[4,0,1],[0,.5,2],[0,,2],null,[0,1,2,3]]){
 const result=reject({vertices,faces:[...faces,invalid]})
 assert.equal(result.invalidFaces,1)
 assert.deepEqual(result.badFaces,[4])
}
for(const x of [NaN,Infinity,'0'])reject({vertices:[[x,0,0],...vertices.slice(1)],faces})
assert.equal(reject({vertices,faces:faces.slice(1)}).openEdges,3)
assert.equal(reject({vertices,faces:[reverse(faces[0]),...faces.slice(1)]}).windingEdges,3)
const duplicate=reject({vertices,faces:[...faces,reverse(faces[0])]})
assert.equal(duplicate.duplicates,1)
assert.equal(duplicate.nonManifold,3)
assert.equal(duplicate.nonManifoldVertices,3)
assert.equal(reject({vertices:[...vertices,[2,0,0]],faces:[...faces,[0,0,1],[0,1,4]]}).degenerates,2)
reject({vertices:[...vertices.slice(0,3),[1,1,0]],faces})
reject({vertices:vertices.map(p=>p.map(x=>x*1e110)),faces})

const second=vertices.map(([x,y,z])=>[2+x/2,y/2,z/2])
const pair={vertices:[...vertices,...second],faces:[...faces,...faces.map(t=>t.map(i=>i+4))]}
const both=check(pair)
assert.ok(both.ok&&both.warnings.length)
assert.equal(both.components,2)
assert.equal(both.volume,3/16)
const inverted=reject({...pair,faces:[...faces,...pair.faces.slice(4).map(reverse)]})
assert.ok(inverted.volume>0)
assert.equal(inverted.reversedComponents,1)
assert.deepEqual(inverted.badFaces,[4,5,6,7])

// Two otherwise closed fans sharing only the origin.
const pinch=reject({
 vertices:[...vertices,...vertices.slice(1).map(p=>p.map(x=>-x))],
 faces:[...faces,...faces.map(t=>reverse(t).map(i=>i?i+3:0))]
})
assert.equal(pinch.openEdges,0)
assert.equal(pinch.nonManifold,0)
assert.equal(pinch.nonManifoldVertices,1)
assert.deepEqual(pinch.badFaces,[0,1,2,4,5,6])
