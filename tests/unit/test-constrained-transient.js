'use strict'
const assert=require('node:assert/strict')
const {solve,inspect}=require('../../src/mechanics/elements')
const impact=require('../../examples/impact.json')
const near=(x,y,tol=1e-8)=>assert(Math.abs(x-y)<tol,x+' vs '+y)
const row=(x,y)=>[x,y,0,0,0,0]
const c=Math.SQRT1_2,basis=[[c,c,0],[-c,c,0],[0,0,1]]
const dt=.005,factors=Array(81).fill(0),supportFactors=factors.map((_,j)=>(j*dt)**2)
const roller={...impact,
 elements:[[1,0,0],[0,1,0]].map(dir=>({type:'Ground1',nodes:[0],props:{dir,k:10}})),
 supports:[{nodes:[0],basis,values:[2*c,null,0]}],
 transient:{dt,factors,supportFactors,alpha:.25,beta:.05}}
const run=(m,settings)=>solve({...m,transient:{...m.transient,...settings}})
// Equal masses and isotropic stiffness give x=y=t^2 and C=.75 I.
const result=solve(roller)
for(const {time:t,U,V,A,R,work,energyResidual,residual} of result.transient.frames){
 for(const i of [0,1]){
  near(U[0][i],t*t);near(V[0][i],2*t);near(A[0][i],2)
  near(R[0][i],2+1.5*t+10*t*t)
 }
 near(energyResidual,0);near(residual,0)
 if(t)assert(work>0)
}
assert.deepEqual(result.R,result.transient.frames.at(-1).R)
assert.equal(inspect(roller).study,'Transient')
for(const key of ['displacement','velocity']){
 const bad={...roller,transient:{...roller.transient,[key]:[row(1,0)]}}
 for(const check of [solve,inspect])assert.throws(()=>check(bad),/violates constraints/)
}

// A two-node link moves y=x+2t^2. Twice the gap stiffness and twice
// the moving mass reproduce the single particle when the offset is zero.
const link={...impact,nodes:[[0,0,0],[1,0,0]],
 elements:[{type:'Ground1',nodes:[0],props:{k:800,interface:{kind:'gap',clearance:.1}}},
  {type:'Ground1',nodes:[1],props:{k:1,dir:[0,1,0]}}],
 inertia:[{node:0,mass:1},{node:1,mass:1}],
 supports:[{nodes:[0,1],values:[null,0,0]}],
 equations:[{kind:'linear',terms:[[1,0,1],[0,0,-1]],value:2}],
 transient:{dt,factors,supportFactors,velocity:[row(-1,0),row(-1,0)]}}
const stationary=run(link,{supportFactors:factors})
const single=run(impact,{dt,factors})
stationary.transient.frames.forEach(({U,V,A,R,kinetic,strain},i)=>{
 const ref=single.transient.frames[i]
 for(const [v,k] of [[U,'U'],[V,'V'],[A,'A']])near(v[0][0],ref[k][0][0])
 near(kinetic,2*ref.kinetic);near(strain,2*ref.strain)
 near(R[0][0]+R[1][0],0)
})
const moving=solve(link)
assert(moving.transient.frames.some(f=>f.iterations>0&&f.U[0][0]<-.1))
let work=0,prev
for(const frame of moving.transient.frames){
 const {time:t,U,V,A,R,residual}=frame
 near(U[1][0]-U[0][0],2*t*t);near(V[1][0]-V[0][0],4*t)
 near(A[1][0]-A[0][0],4)
 near(A[0][0]+A[1][0]+800*Math.min(0,U[0][0]+.1),0)
 near(R[0][0]+R[1][0],0);near(R[1][0],A[1][0]);near(residual,0)
 if(prev)work+=(t*t-prev.time**2)*(R[1][0]+prev.R[1][0])
 near(frame.work,work)
 prev=frame
}
assert(Math.abs(work)>.01)
// The independent history includes nonzero loading at initialization.
const path=factors.map((_,j)=>1-j/50)
for(const model of [roller,link]){
 const loaded={...model,loads:[{kind:'nodal',nodes:[0],vector:[2]}]}
 const separate=run(loaded,{loadFactors:[path]})
 const common=run(loaded,{factors:path})
 assert.deepEqual(separate.transient.frames,common.transient.frames)
 near(separate.f[0][0],2*path.at(-1))
}
console.log('Constrained Newmark passed rotated motion, tied impact, affine acceleration, work and initial checks.')
