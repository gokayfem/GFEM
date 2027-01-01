'use strict'
const assert=require('node:assert/strict')
for(const file of require('../../scripts/print-order.json'))require('../../'+file)
const {run}=globalThis.PrintJob
const options={bed:[80,80,40],up:'+Z',wall:.8}
const inspect=(source,overrides)=>run({task:'inspect',source,options:{...options,...overrides}})
const output=format=>run({task:'export',format})
function blocked(){
 for(const format of ['stl','3mf'])assert.throws(()=>output(format),/before export/)
}

blocked()
const wedge={name:'wedge',vertices:[[1,2,3],[7,2,3],[1,6,3],[1,2,5]],
 faces:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]}
const clean=inspect(wedge)
assert.equal(clean.ready,true)
assert.deepEqual(clean.pose.size,[6,4,2])
const layer=run({task:'slice',z:1})
assert.equal(layer.closed,true)
assert.equal(layer.area,3)
const imported=PrintSTL.read(output('stl'))
assert.deepEqual(PrintAudit.check(imported).dimensions,clean.pose.size)
assert.deepEqual(imported.vertices.slice().sort(),clean.mesh.vertices.slice().sort())
assert.deepEqual([...output('3mf').slice(0,4)],[80,75,3,4])

// A smaller bed invalidates export even when the mesh checks are cached.
const bed=[3,5,7]
const outside=inspect(undefined,{bed})
assert.equal(outside.pose.fits,false)
assert.equal(outside.ready,false)
for(const key of ['audit','crossings','wall'])assert.equal(outside[key],clean[key])
blocked()
const rotated=inspect(undefined,{bed,auto:true,wall:1})
assert.equal(rotated.ready,true)
assert.notEqual(rotated.wall,clean.wall)
assert.deepEqual(PrintAudit.check(PrintSTL.read(output('stl'))).dimensions,[2,4,6])

const open=inspect({...wedge,faces:wedge.faces.slice(1)})
assert.equal(open.audit.ok,false)
assert.equal(open.ready,false)
blocked()
const flipped={...wedge,faces:[[0,1,2],...wedge.faces.slice(1)]}
assert.equal(inspect(flipped).ready,false)
const fixed=run({task:'repair',source:flipped})
assert.ok(fixed.changes.length)
blocked()
assert.equal(inspect(fixed.mesh).ready,true)
assert.equal(PrintAudit.check(PrintSTL.read(output('stl'))).ok,true)

const lattice=run({task:'lattice',params:{pitch:4,wall:2}})
const grid=inspect(lattice.surface)
assert.equal(grid.ready,true)
assert.deepEqual(grid.pose.size,[34,18,3])
assert.equal(run({task:'slice',z:1.5}).area,34*18-32*4)

// A fully dense design gives a known envelope after thresholding.
const design=run({task:'topology',params:{fraction:1,iterations:1,threshold:.5,cell:2}})
assert.equal(design.history.length,2)
const solid=inspect(design.surface)
assert.equal(solid.ready,true)
assert.deepEqual(solid.pose.size,[20,10,10])
