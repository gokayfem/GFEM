'use strict'
const assert=require('node:assert/strict')
const {solve,inspect}=require('../../src/mechanics/elements')
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<=tol,a+' != '+b)
const dt=.01,row=x=>[x,0,0,0,0,0]
const model=(supportFactors,more={})=>({nodes:[[0,0,0],[1,0,0]],elements:[{type:'Spring2',nodes:[0,1],props:{k:100}}],
 supports:[{nodes:[0],values:[1,0,0]},{nodes:[1],values:[null,0,0]}],inertia:[{node:1,mass:1}],loads:[],
 transient:{dt,factors:supportFactors.map(()=>0),supportFactors,...more}})
const frames=m=>solve(m).transient.frames

// A delayed start stays at rest through the hold.
const delayed=[0,0,...Array.from({length:19},(_,i)=>(i+1)/19)]
for(const path of [delayed,[0,0,...Array(19).fill(1)],[.5,.5,.2,.1]]){
 const f=frames(model(path,{displacement:[row(path[0]),row(path[0])]}))
 for(const i of [0,1]){near(f[i].V[0][0],0);near(f[i].A[0][0],0);near(f[i].U[1][0],path[0])}
 assert(f[2].V[0][0]*(path[2]-path[1])>0)
}
// An explicit zero velocity agrees with that start.
const rest=model(delayed,{velocity:[row(0),row(0)]})
assert.equal(inspect(rest).study,'Transient')
assert.deepEqual(frames(rest),frames(model(delayed)))

// The same hold through an affine offset.
const tied={...model(delayed),supports:[{nodes:[0],values:[null,0,0]},{nodes:[1],values:[null,0,0]}],
 inertia:[{node:0,mass:1},{node:1,mass:1}],equations:[{kind:'linear',terms:[[0,0,1]],value:1}]}
const g=frames(tied)
near(g[0].V[0][0],0);near(g[1].A[0][0],0);near(g[5].U[0][0],delayed[5])

// Smooth histories keep the three-point estimate.
const smooth=Array.from({length:21},(_,i)=>.5*(i*dt)+3*(i*dt)**2)
const s=frames(model(smooth))
near(s[0].V[0][0],.5);near(s[0].A[0][0],6,1e-6)

// An explicit initial rate overrides the estimate.
near(frames(model(smooth,{supportRate:.5}))[0].A[0][0],6,1e-6)
const ramp=Array.from({length:6},(_,i)=>i*dt)
const r=frames(model(ramp,{supportRate:0,velocity:[row(0),row(0)]}))
near(r[0].V[0][0],0);near(r[0].A[0][0],2/dt,1e-6);near(r[1].V[0][0],2)
for(const bad of [model(ramp,{supportRate:NaN}),model(ramp,{supportRate:'1'}),
 {...model(ramp),transient:{dt,factors:[0,0],supportRate:0}}])
 for(const check of [solve,inspect])assert.throws(()=>check(bad),/supportRate/)
console.log('Delayed support motion starts from rest and smooth motion is preserved.')
