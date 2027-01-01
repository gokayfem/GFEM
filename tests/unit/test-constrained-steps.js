'use strict'
const assert=require('node:assert/strict')
const {solve}=require('../../src/mechanics/elements')
const examples=require('../../src/models/advanced-examples')
function near(x,y){assert(Math.abs(x-y)<1e-8*Math.max(1,Math.abs(y)),x+' vs '+y)}
const c=Math.SQRT1_2,basis=[[c,c,0],[-c,c,0],[0,0,1]]
// The support enforces x+y=2s. Contact at x=-1 adds another 20 N/mm.
const contact={
 nodes:[[0,0,0]],
 elements:[{dir:[1,0,0],k:10},{dir:[0,1,0],k:10},
  {dir:[1,0,0],k:20,interface:{kind:'gap',clearance:1}}]
  .map(props=>({type:'Ground1',nodes:[0],props})),
 supports:[{nodes:[0],basis,values:[2*c,null,0]}],
 loads:[{kind:'nodal',nodes:[0],vector:[-40]}],
 steps:{factors:[0,.25,1,0],supportFactors:[0,.5,.25,1]}
}
const frames=solve(contact).steps.frames
for(const {factor:a,supportFactor:s,U,R,residual} of frames){
 const x=s-2*a>=-1?s-2*a:(s-2*a-1)/2,y=2*s-x
 near(U[0][0],x);near(U[0][1],y)
 near(R[0][0],10*y);near(R[0][1],10*y)
 near(residual,0)
}
// Replace the moving roller by an equivalent affine equation.
const linear={...contact,supports:[{nodes:[0],values:[null,null,0]}],
 equations:[{kind:'linear',terms:[[0,0,1],[0,1,1]],value:2}]}
assert.deepEqual(solve(linear).steps.frames,frames)
const prescribed=solve({...linear,equations:[...linear.equations,
 {kind:'linear',terms:[[0,0,1]],value:-2}]})
assert.equal(prescribed.solver.method,'prescribed')
for(const {supportFactor:s,U} of prescribed.steps.frames){
 near(U[0][0],-2*s);near(U[0][1],4*s)
}
const arm=solve({...examples.arm,steps:{factors:[.5,1,-1]}})
const reference=solve(examples.arm)
for(const {factor,U,R} of arm.steps.frames){
 near(U[4][1],U[3][1]+30*U[3][5])
 for(const [i,row] of R.entries())row.forEach((v,j)=>near(v,factor*reference.R[i][j]))
}
// Rotate both the uniaxial coupon and its roller supports about Z.
const rotate=([x,y,z])=>[c*(x-y),c*(x+y),z]
const coupon=structuredClone(examples.j2)
coupon.nodes=coupon.nodes.map(rotate)
coupon.loads[0].vector=rotate(coupon.loads[0].vector)
coupon.supports.forEach(s=>s.basis=basis)
const full=solve(coupon),factors=coupon.steps.factors
full.steps.frames.forEach(({U},i)=>near(c*(U[1][0]+U[1][1]),[.026,.05,.151,.252,.226,.20][i]))
const part=solve({...coupon,steps:{factors:factors.slice(0,4)}})
const restart=JSON.parse(JSON.stringify(part.steps.checkpoint))
const resumed=solve({...coupon,steps:{restart,factors:factors.slice(4)}})
assert.deepEqual(resumed.steps.frames,full.steps.frames.slice(4))
assert.deepEqual(resumed.steps.checkpoint,full.steps.checkpoint)
near(full.results[0].dissipation,2500)
console.log('Constrained steps passed contact, affine motion, rigid arm, rotated yielding and restart.')
