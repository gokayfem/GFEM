'use strict'
const assert=require('node:assert/strict')
const {check}=require('../../src/print/intersections')
assert.equal(globalThis.PrintIntersections.check,check)

const base=[[0,0,0],[4,0,0],[0,4,0]]
function pair(extra,expected,second=[3,4,5]){
 const mesh={vertices:base.concat(extra),faces:[[0,1,2],second]}
 const original=JSON.stringify(mesh)
 const report={pairs:expected,badFaces:expected?[0,1]:[],complete:true,warning:''}
 assert.deepEqual(check(mesh),report)
 assert.equal(JSON.stringify(mesh),original)
 // Reverse winding, exchange face order and move the plane off the XY axes.
 assert.deepEqual(check({
  vertices:mesh.vertices.map(([x,y,z])=>[x+1e9,y+1e9,x+y+z+1e9]),
  faces:[second.slice().reverse(),[0,1,2]]
 }),report)
}
pair([[1,1,-1],[1,1,1],[5,1,1]],1)
pair([[3,3,-1],[3,3,1],[5,3,1]],0)
pair([[1,1,0],[2,1,0],[1,2,0]],1)
pair([[3,3,0],[4,3,0],[3,4,0]],0)
pair([[-1,1,0],[5,1,0],[5,2,0]],1)
pair([[1,1,0],[1,1,1],[2,1,1]],1)
pair([[1,1,.001],[2,1,.001],[1,2,.001]],0)
pair([[0,-1,0]],0,[1,0,3])
pair([[0,0,1]],0,[1,0,3])
pair([[1,1,0]],1,[1,0,3])
pair([[-1,0,0],[0,-1,0]],0,[0,3,4])
pair([[1,1,-1],[1,1,1]],1,[0,3,4])
pair([[1,1,0],[1,2,0]],1,[0,3,4])
const tetra={vertices:base.concat([[0,0,4]]),faces:[[0,2,1],[0,1,3],[1,2,3],[0,3,2]]}
assert.deepEqual(check(tetra),{pairs:0,badFaces:[],complete:true,warning:''})
for(const faces of [new Array(200001),[[0,1,9]],[[0,0,2]]]){
 const result=check({vertices:base,faces})
 assert.equal(result.complete,false)
 assert.ok(result.warning)
}
console.log('Print intersection checks passed')
