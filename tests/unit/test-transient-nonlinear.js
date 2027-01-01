'use strict'
const assert=require('node:assert/strict')
const {solve}=require('../../src/mechanics/elements')
const impact=require('../../examples/impact.json')
const near=(a,b,tol=1e-10)=>assert(Math.abs(a-b)<tol,a+' != '+b)
const row=x=>[x,0,0,0,0,0]
// The particle crosses the clearance in .1 s. Contact lasts a half
// period at omega=20, followed by free flight at velocity +1.
let error=Infinity,drift=Infinity
for(const rate of [1,2,4]){
 const {dt,factors}=impact.transient
 const result=solve({...impact,solver:rate===2?'sparse':'band',
  transient:{...impact.transient,dt:dt/rate,factors:Array(rate*(factors.length-1)+1).fill(0)}})
 const {frames,maxEnergyResidual}=result.transient
 near(frames[20*rate].U[0][0],-.1)
 near(frames[36*rate].U[0][0],-.1-Math.sin(1.6)/20,.00008)
 assert(frames.some(q=>q.iterations>0))
 assert(frames.every(q=>q.residual<1e-9&&q.dissipated===0))
 assert(!result.results[0].resultants[0].active)
 const next=Math.abs(result.U[0][0]-(.2-Math.PI/20))
 assert(next<error/3&&maxEnergyResidual<drift)
 error=next
 drift=maxEnergyResidual
}
assert(error<2e-6&&drift<.00008)
const bond={type:'Ground1',nodes:[0],props:{k:100,interface:{kind:'cohesive',onset:.1,failure:.3}}}
// The predictor reaches .12, but the accepted solution remains elastic.
const trial=solve({...impact,elements:[bond],transient:{dt:.1,velocity:[row(1.2)],factors:[0,0]}})
near(trial.U[0][0],.096)
near(trial.results[0].resultants[0].maxOpening,.096)
near(trial.results[0].dissipation,0)
assert(trial.transient.frames[1].iterations>=2)
// Drive through onset to half of the fracture work, then unload.
// The parallel linear spring exercises mixed response and linear assembly.
const drive=solve({...impact,elements:[bond,{type:'Ground1',nodes:[0],props:{k:25}}],
 supports:[{nodes:[0],values:[.1,0,0]}],
 transient:{dt:.1,alpha:.5,beta:.01,factors:[0,0,0,0],supportFactors:[0,1,2,1]}})
const end=drive.transient.frames.at(-1)
near(end.materialLoss,.75)
near(end.dampingLoss,.525)
near(end.strain,.25)
near(end.energyResidual,0)
near(end.R[0][0],drive.R[0][0])
near(drive.results[0].resultants[0].maxOpening,.2)
const initial=solve({...impact,transient:{dt:.001,factors:[0,0],displacement:[row(-.15)]}})
near(initial.transient.frames[0].A[0][0],20)
near(initial.transient.frames[0].strain,.5)
assert.throws(()=>solve({...impact,transient:{...impact.transient,dt:-1}}),/positive/)
console.log('Nonlinear Newmark impact refinement, trial rollback, prescribed motion and dissipation passed.')
