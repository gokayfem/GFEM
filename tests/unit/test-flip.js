'use strict'
const assert=require('node:assert/strict')
const flip=require('../../src/mesh/surface-flip')
const {score}=require('../../src/mesh/surface-extract')
const vertices=[[0,0,0],[3,0,0],[3,2,0],[0,1,0]]
const faces=[[0,1,2],[0,2,3]],field=new Float64Array(12)
const mesh={vertices,faces,field}
const worst=m=>Math.min(...m.faces.map(f=>score(f.map(i=>m.vertices[i]))))
const result=flip(mesh)
assert.equal(result.vertices,vertices)
assert.equal(result.field,field)
assert.deepEqual(mesh.faces,[[0,1,2],[0,2,3]])
assert.deepEqual(result.faces,[[2,3,1],[0,1,3]])
assert(worst(result)>worst(mesh))
assert.deepEqual(flip(result),result)
const unchanged=(m,crease)=>assert.deepEqual(flip(m,crease),m)
unchanged({...mesh,faces:[faces[0]]})
unchanged({...mesh,faces:[[0,1,2],[0,3,2]]})
unchanged({...mesh,faces:[...faces,[1,3,0]]})
unchanged({...mesh,faces:[...faces,[2,0,1]]})
unchanged({...mesh,vertices:[...vertices.slice(0,3),[-2,-1,0]]})
const tilted={...mesh,vertices:[...vertices.slice(0,3),[0,1,.1]]}
assert(worst(flip(tilted))>worst(tilted))
unchanged(tilted,5)
unchanged({...mesh,vertices:[...vertices.slice(0,3),[0,1,.6]]},180)
console.log('Surface edge flips passed')

