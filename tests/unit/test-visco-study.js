'use strict'
const assert=require('node:assert/strict')
const V=require('../../src/studies/visco-study')
const near=(x,y,tol=1e-9)=>assert(Math.abs(x-y)<tol*Math.max(1,Math.abs(y)),x+' != '+y)
const {model,options}=V.example(),force=V.creep().model
const tip=model.groups.Tip[0],root=model.groups.Root[0]
const total=(r,group)=>group.reduce((v,i)=>v+r.R[i][0],0)
const g=.6,tau=3
const single={...options,branches:[{fraction:g,tau}]}
const samples=[]
const creep=V.run(force,single,null,(t,T,get)=>samples.push(get().U))
const relax=V.run(model,single)
for(const [i,a] of relax.history.entries()){
 const b=creep.history[i],G=1-g+g*Math.exp(-a.time/tau)
 const J=(1-g*Math.exp(-(1-g)*a.time/tau))/(1-g)
 near(a.mean,.04)
 near(a.reaction,100*G)
 near(a.dissipated,2*g*(1-Math.exp(-2*a.time/tau)))
 near(b.dissipated,2*g/(1-g)*(1-Math.exp(-2*(1-g)*a.time/tau)))
 near(b.mean,.04*J)
 for(const id of tip)near(samples[i][id][0],.04*J)
}
near(total(creep,root),-100)
near(total(relax,tip),relax.history.at(-1).reaction)
near(total(relax,root),-relax.history.at(-1).reaction)
for(const m of [model,force]){
 const a=V.run(m,options)
 for(const [i,h] of a.history.entries()){
  near(h.G,.4+.35*Math.exp(-h.time/8)+.25*Math.exp(-h.time/24))
  near(h.work,h.stored+h.dissipated)
  assert(h.dissipated>=0)
  if(i)assert(h.dissipated>a.history[i-1].dissipated)
 }
 const end=V.run(m,{...options,steps:1}).history.at(-1)
 near(end.mean,a.history.at(-1).mean)
 near(end.reaction,a.history.at(-1).reaction)
 near(V.run(m,{...options,duration:1e5,steps:1}).history.at(-1).J,2.5)
}
// A force applied on the prescribed end enters the reaction once.
const both=V.run({...model,loads:force.loads},options)
for(const a of both.history)near(a.reaction,100*(a.G-1))
const split=V.run(force,{...single,branches:[{fraction:.2,tau},{fraction:.4,tau}]})
split.history.forEach((x,i)=>near(x.J,creep.history[i].J))
for(const bad of [{branches:[]},{branches:[{fraction:1,tau}]},{branches:[{fraction:.2,tau:0}]},{group:'unknown'},{axis:3},{duration:0},{steps:0},{dt:1}])
 assert.throws(()=>V.run(model,{...options,...bad}),/Viscoelasticity/)
for(const bad of [{steps:{factors:[1]}},{props:{...model.props,eigen:.1}},{props:{...model.props,bbar:true}}])
 assert.throws(()=>V.run({...model,...bad},options),/Viscoelasticity/)
console.log('Generalized Maxwell solid passed analytic creep, relaxation, dissipation, reaction balance, combined loads, duplicate rates and timeline checks.')
