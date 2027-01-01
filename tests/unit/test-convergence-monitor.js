'use strict'
const assert=require('node:assert/strict')
const c=require('../../src/studies/convergence-study')
const P=require('../../src/project/project')
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const beam=(vector,tip=[0,0,0,null,0,0])=>({nodes:[[0,0,0],[100,0,0]],elements:[{type:'Beam2',nodes:[0,1]}],
 props:{E:2e5,rho:7.8e-9},supports:[{nodes:[0],values:[0,0,0,0,0,0]},{nodes:[1],values:tip}],
 loads:[{kind:'nodal',nodes:[1],vector}],transient:{dt:.002,factors:seq(11,()=>1)}})

// Pure torsion moves no translation, so rotations must govern.
const twist=beam([0,0,0,1e4])
const coarse=c.run(twist,{kind:'time',tolerance:.005,maxLevels:4})
assert.equal(coarse.summary.converged,false)
assert.equal(coarse.summary.peakDisplacement,0)
assert.ok(coarse.summary['Peak rotation · rad']>0&&coarse.summary.relativeChange>.1)
assert.equal(coarse.summary['Governing component'],'Node index 1 · RX')
assert.equal(coarse.curves['Peak rotation · rad'].length,4)
assert.ok(coarse.reason)
twist.transient={dt:1e-5,factors:seq(21,()=>1)}
const resolved=c.run(twist,{kind:'time',tolerance:.01,maxLevels:8}).summary
assert.equal(resolved.converged,true)
assert.ok(resolved.levels>3&&resolved.observedOrder>1.8&&resolved.observedOrder<2.2)

// A fast drifting body must not hide an unresolved oscillator.
const ground=(node,k,dir=[1,0,0])=>({type:'Ground1',nodes:[node],props:{k,dir}})
const pair={nodes:[[0,0,0],[1,0,0]],elements:[ground(0,100),ground(1,1e-9)],
 supports:[{nodes:[0,1],values:[null,0,0]}],inertia:[{node:0,mass:1},{node:1,mass:1}],
 loads:[{kind:'nodal',nodes:[0],vector:[1]}],
 transient:{dt:.3,factors:seq(11,()=>1),velocity:[[0,0,0,0,0,0],[1000,0,0,0,0,0]]}}
const hidden=c.run(pair,{kind:'time',tolerance:.005,maxLevels:4}).summary
assert.equal(hidden.converged,false)
assert.ok(hidden.peakDisplacement>2999&&hidden.relativeChange>.1)
assert.equal(hidden['Governing component'],'Node index 0 · X')
assert.equal(hidden['Peak rotation · rad'],undefined)

// Components of one node are scaled separately.
const single={nodes:[[0,0,0]],elements:[ground(0,100),ground(0,4,[0,1,0])],supports:[{nodes:[0],values:[null,null,0]}],
 inertia:[{node:0,mass:1}],loads:[{kind:'nodal',nodes:[0],vector:[1,0]}],
 transient:{dt:.1,factors:seq(21,()=>1),displacement:[[0,.06,0,0,0,0]]}}
const mixed=c.run(single,{kind:'time',tolerance:.015,maxLevels:4}).summary
assert.equal(mixed.converged,false)
assert.ok(mixed.relativeChange>.02)
assert.equal(mixed['Governing component'],'Node index 0 · X')

// Roundoff in unexcited components of an oblique beam does not block convergence.
const oblique={nodes:seq(6,i=>[12*i,0,16*i]),elements:seq(5,i=>({type:'Beam2',nodes:[i,i+1]})),
 props:{E:2e5,rho:7.8e-9,width:10,height:10},supports:[{nodes:[0],values:[0,0,0,0,0,0]}],
 loads:[{kind:'nodal',nodes:[5],vector:[60,0,80]}],transient:{dt:2e-5,factors:seq(21,i=>Math.min(1,i/10))}}
const axial=c.run(oblique,{kind:'time',tolerance:.01,maxLevels:7}).summary
assert.equal(axial.converged,true)
assert.match(axial['Governing component'],/· [XZ]$/)

// No response cannot converge, including through the project interface.
const {model,options}=c.example()
model.transient.factors=model.transient.factors.map(()=>0)
const still=c.run(model,options)
assert.equal(still.summary.converged,false)
assert.equal(still.summary.levels,1)
assert.match(still.reason,/No monitored/)
model.supports[0].values=[.5,0,0]
model.transient.displacement=[[.5,0,0,0,0,0],[.5,0,0,0,0,0]]
assert.equal(c.run(model,options).summary.converged,false)
const p=P.empty(),id=P.addModel(p,model,'convergence',options)
const out=P.execute(p,id)
assert.equal(out.summary.converged,false)
assert.ok(out.reason)
console.log('Time convergence monitors rotations, scales components separately and rejects an absent response.')
