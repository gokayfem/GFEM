'use strict'
const assert=require('node:assert/strict')
const io=require('../../src/io/surface-io'),library=require('../../src/mechanics/elements')
const {readOBJ,writeOBJ,asShell}=io
assert.equal(globalThis.surfaceIO,io)
const v='v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\n'
const mesh=readOBJ(v+'vt .1 1e-1\nvn 0 0 1\nf -4/1/1 -3//-1 3/-1 4 # quad\n')
assert.deepEqual(mesh.faces,[[0,1,2,3]])
assert.deepEqual(readOBJ(writeOBJ(mesh)),mesh)
for(const bad of ['f 0 2 3','f 1 2 5','f -5 2 3','f 1 2 2','f 1 2 3 4 1','f 1 2 3//1','f 1 2 3/','v 1 NaN 0','v 0 0 1e999'])
 assert.throws(()=>readOBJ(v+bad+'\nf 1 2 3'))
assert.throws(()=>readOBJ('v 0 0 0\n'.repeat(30001)+'f 1 2 3'),/30,000/)
assert.throws(()=>asShell({...mesh,faces:[[0,2,1,3]]}),/Crossed/)
function testShell(input,types){
 const model=asShell(input)
 assert.deepEqual(model.elements.map(e=>e.type),types)
 assert.deepEqual(model.loads,[])
 assert.deepEqual(model.supports,[])
 assert.deepEqual(model.groups.Surface,model.elements.map(e=>e.nodes))
 library.topology(model)
 for(const e of model.elements)library.types[e.type].make(e.nodes.map(i=>model.nodes[i]),model.props)
 return model
}
testShell(mesh,['Shell4'])
mesh.vertices[2][2]=1e-12
testShell(mesh,['Shell4'])
mesh.vertices[2][2]=.25
testShell(mesh,['Shell3','Shell3'])
// The remesher measures deviation and area using diagonal 0-2. Warped
// shell geometry must follow those same triangles whenever they are valid.
const warped={vertices:[[0,0,0],[2,0,0],[2,2,.2],[0,1,0]],faces:[[0,1,2,3]]}
assert.deepEqual(testShell(warped,['Shell3','Shell3']).groups.Surface,[[0,1,2],[0,2,3]])
// A concave face has just one interior diagonal. Both resulting triangles
// must have the original winding and cover the polygon exactly once.
for(const sign of [1,-1])for(let i=0;i<4;i++){
 const vertices=[[0,0,0],[2,0,0],[.5,.5,0],[0,2,0]]
 const face=[0,1,2,3].map(j=>(i+sign*j+4)%4)
 const shell=testShell({vertices,faces:[face]},['Shell3','Shell3'])
 for(const q of shell.groups.Surface){
  const [[x,y],[a,b],[c,d]]=q.map(n=>shell.nodes[n])
  assert.equal((a-x)*(d-y)-(b-y)*(c-x),sign)
 }
}
assert.equal(testShell(readOBJ(v+'f 1 3 4'),['Shell3']).nodes.length,3)
console.log('Surface OBJ and shell conversion passed')
