'use strict'
const assert=require('node:assert/strict')
const skin=require('../../src/mesh/element-skin')
const example=require('../../src/models/element-examples')
const {topology}=require('../../src/mechanics/elements')
const lug=require('../../examples/lug.json')
const mesh=skin(lug)
assert.equal(globalThis.elementSkin,skin)
assert.deepEqual(Object.keys(mesh).sort(),['faces','name','vertices'])
assert.equal(mesh.name,lug.name)
const sides=[...topology(lug).bounds.values()]
const exterior=new Set(sides.flatMap(s=>s.inds))
assert.equal(mesh.faces.length,880)
assert.equal(mesh.faces.length,4*sides.length)
assert(mesh.faces.every(f=>f.length===3))
assert.equal(mesh.vertices.length,440)
assert.deepEqual(mesh.vertices,[...exterior].map(i=>lug.nodes[i]))
assert(!mesh.vertices.some(v=>lug.nodes.includes(v)))
assert(require('../../src/mesh/surface-topology').analyze(mesh).edges.every(e=>e.faces.length===2))
for(const [type,count] of Object.entries({
 Tet4:36,Tet10:144,Hex8:18,Hex20:72,Hex27:72,Wedge15:104,Wedge18:104,
 Pyramid13:72,Pyramid14:72,Shell3:16,Shell4:8,Tri6:32,Quad4:4,Mem6:32,Mem9:16
}))assert.equal(skin(example(type)).faces.length,count,type)
for(const type of ['Quad8','Quad9']){
 const m=example(type),ids=m.elements[0].nodes
 m.nodes[ids[4]][2]=2
 if(type==='Quad9')m.nodes[ids[8]][2]=3
 const {vertices,faces}=skin(m)
 assert.equal(vertices[faces[0][2]][2],type==='Quad9'?3:1)
}
assert.throws(()=>skin(example('Truss2')),/No exterior/)
const shell=example('Shell4')
shell.elements[0].nodes.reverse()
assert.throws(()=>skin(shell),/winding/)
console.log('Element skin tests passed')
