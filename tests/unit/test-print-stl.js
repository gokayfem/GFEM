'use strict'
const assert=require('node:assert/strict')
const {read,write}=require('../../src/print/stl')
const text=`solid panel
facet normal 0 0 1
outer loop
vertex 0 0 0
vertex 1e0 0 0
vertex 0 1 0
endloop
endfacet
endsolid panel`
const mesh=read(Buffer.from(text))
assert.deepEqual(mesh,{name:'panel',vertices:[[0,0,0],[1,0,0],[0,1,0]],faces:[[0,1,2]]})
mesh.name='solid binary'
mesh.faces.push([2,1,0])
const bytes=write(mesh)
assert.equal(bytes.length,184)
assert.equal(new DataView(bytes.buffer).getFloat32(92,true),1)
assert.deepEqual(read(Buffer.concat([Buffer.alloc(7),bytes]).subarray(7)),mesh)
assert.throws(()=>read(bytes.slice(1)))
assert.throws(()=>read(Buffer.from(text.replace('1e0','NaN'))))
assert.throws(()=>write({...mesh,faces:[[0,1,3]]}))
new DataView(bytes.buffer).setFloat32(96,Infinity,true)
assert.throws(()=>read(bytes))
