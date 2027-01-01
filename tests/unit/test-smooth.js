'use strict'
const assert=require('node:assert/strict')
const smooth=require('../../src/mesh/surface-smooth')
const {analyze}=require('../../src/mesh/surface-topology')
assert.equal(globalThis.smoothSurface,smooth)

// Full projection would move the last vertex across the opposite diagonal.
const quad={vertices:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],faces:[[0,1,2,3]]}
assert.equal(smooth(quad,()=>[1,0,0],45,3),quad)
assert.deepEqual(quad.vertices[3],[.25,.75,0])
assert.equal(analyze(quad).area,.75)

const rim=[[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]]
const fan={vertices:[...rim,[.45,0,0]],faces:rim.map((_,i)=>[i,(i+1)%4,4])}
smooth(fan,p=>p,45)
assert.deepEqual(fan.vertices.slice(0,4),rim)
assert.ok(Math.abs(fan.vertices[4][0])<.01)

// The apex is an interior vertex but every radial edge is a crease.
fan.vertices[4]=[.45,0,2]
smooth(fan,()=>assert.fail('projected a fixed vertex'),45)
assert.deepEqual(fan.vertices[4],[.45,0,2])
console.log('Surface smoothing passed')
