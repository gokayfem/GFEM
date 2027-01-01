'use strict'
const assert=require('node:assert/strict')
const {check}=require('../../src/print/thickness.js')

const plate={
 vertices:[[0,0,0],[4,0,0],[4,3,0],[0,3,0],[0,0,.5],[4,0,.5],[4,3,.5],[0,3,.5]],
 faces:[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
        [1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]]
}
const original=JSON.stringify(plate)
const report=check(plate,.6)
assert.deepEqual(report.thin,[0,1,2,3])
assert.equal(report.minimum,.5)
assert.equal(report.sampled,12)
assert.match(report.warning,/Approximate/)
assert.deepEqual(check(plate,.5).thin,[])
assert.equal(JSON.stringify(plate),original)

// A second plate along the same rays must not obscure the nearer exit.
const pair={
 vertices:plate.vertices.concat(plate.vertices.map(([x,y,z])=>[x,y,z+2])),
 faces:plate.faces.concat(plate.faces.map(f=>f.map(i=>i+8)))
}
assert.deepEqual(check(pair,.6).thin,[0,1,2,3,12,13,14,15])
const open=check({vertices:plate.vertices,faces:[[0,1,2],[0,0,0]]},1)
assert.equal(open.minimum,null)
assert.equal(open.sampled,0)
assert.deepEqual(open.thin,[])
assert.match(open.warning,/0 of 2/)
assert.throws(()=>check(plate,NaN))
assert.match(check({vertices:[],faces:new Array(200001)},1).warning,/size limits/)
console.log('Print thickness checks passed')
