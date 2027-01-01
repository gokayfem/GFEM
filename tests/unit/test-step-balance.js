'use strict'
const assert=require('node:assert/strict')
const {solve}=require('../../src/mechanics/elements')

// A constrained 100 MN reaction in X must not hide a 3 mN load in Y.
// In compression the parallel gap closes, giving k = 1 + 2 N/mm.
const model={
 nodes:[[0,0,0]],
 elements:[{k:1e8,dir:[1,0,0]},{k:1,dir:[0,1,0]},
  {k:2,dir:[0,1,0],interface:{kind:'gap',clearance:0}}]
  .map(props=>({type:'Ground1',nodes:[0],props})),
 supports:[{nodes:[0],values:[1,null,0]}],
 loads:[{kind:'nodal',nodes:[0],vector:[0,-.003]}],
 steps:{factors:[1,-1,0],supportFactors:[1,1,1]}
}
for(const solver of ['band','sparse']){
 const {frames}=solve({...model,solver}).steps
 for(const [i,u] of [-.001,.003,0].entries()){
  assert(Math.abs(frames[i].U[0][1]-u)<1e-14,solver+' lost the Y displacement')
  assert(frames[i].residual<1e-14)
 }
}
// Projected y=z has two unit springs plus the gap under compression.
const tied={...model,elements:[...model.elements,{type:'Ground1',nodes:[0],props:{dir:[0,0,1],k:1}}],
 supports:[{nodes:[0],values:[1,null,null]}],
 equations:[{kind:'linear',terms:[[0,1,1],[0,2,-1]],value:0}]}
const frames=solve(tied).steps.frames
for(const [i,u] of [-.00075,.0015,0].entries()){
 assert(Math.abs(frames[i].U[0][2]-u)<1e-14)
 assert(frames[i].residual<1e-14)
}
console.log('Independent loaded equations balance despite a large orthogonal reaction.')
