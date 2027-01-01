'use strict'
const assert=require('node:assert/strict')
const makeSparse=require('../../src/solver/sparse')

// Baseline ordering with tied degrees, a repeated local index, two DOFs
// sharing every incident cell, a cycle requiring fill and an isolated DOF.
const blocks=[[0,1,2,2],[1,2,3],[3,4,5],[5,6],[6,7],[7,8],[8,0],[4,7]]
const perm=[3,4,5,7,9,8,1,6,2,0]
const ptr=[0,1,4,7,11,15,18,22,25,27,28]
const col=[0,1,6,8,2,3,6,3,4,5,6,4,5,6,7,5,6,7,6,7,8,9,7,8,9,8,9,9]
// Prepend isolated vertices to exercise both sides of the bit table limit.
for(const offset of [0,11991,11992]){
 const graph=makeSparse(offset+10,blocks.map(a=>a.map(i=>i+offset)))
 for(const [key,expected] of Object.entries({perm,ptr,col})){
  const actual=graph[key]
  for(let i=0;i<offset;i++)assert.equal(actual[i],i)
  assert.deepEqual([...actual.subarray(offset)],expected.map(i=>i+offset))
 }
}
assert.throws(()=>makeSparse(13000,[Array.from({length:13000},(_,i)=>i),
 ...Array.from({length:13000},(_,i)=>[i])]),/limits/)
console.log('Sparse symbolic ordering and fill passed for compact and large graphs.')
