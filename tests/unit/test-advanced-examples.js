'use strict'
const assert=require('node:assert/strict')
const {solve}=require('../../src/mechanics/elements')
const examples=require('../../src/models/advanced-examples')
function near(a,b){
 assert(Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),a+' vs '+b)
}
const cases={}
for(const [key,model] of Object.entries(examples)){
 assert(model.name&&model.notes)
 const s=solve(JSON.parse(JSON.stringify(model)))
 assert(s.residual<1e-7,key)
 cases[key]=s
}
const {j2,neo,ortho,mixed,panel,pulse,bond,torque,arm,tube}=cases
function checkPath(result,values){
 const frames=result.steps.frames
 assert.equal(frames.length,values.length)
 frames.forEach((q,i)=>near(q.U[1][0],values[i]))
}
// Peak strain = 260/E + (260 - 250)/H. Only the elastic part recovers.
checkPath(j2,[.026,.05,.151,.252,.226,.20])
near(j2.results[0].peak,0)
near(j2.results[0].dissipation,250*2000*.005)
checkPath(neo,[5,10,15,20])
// Under uniaxial extension the lateral Cauchy stresses vanish.
const lateral=1+neo.U[3][1]/10,J=1.5*lateral**2
near(neo.results[0].samples[0][1],0)
near(neo.results[0].samples[0][0],3/2.9*(1.5**2-lateral**2)/J)
near(ortho.U[1][0],.04)
near(ortho.U[3][1],-10*.28*10/135000)
near(mixed.U[1][0],-.04)
mixed.results[0].pressure.forEach((p,i)=>near(p,i===0?.01:0))
near(panel.U[14][2],.05831576634)
near(panel.U[12][2],panel.U[14][2])
assert.equal(panel.results[0].samples.length,32)
near(pulse.transient.frames[20].U[4][2],.05916478277)
near(pulse.transient.maxEnergyResidual,0)
checkPath(bond,[.05,.1,.2,.15,.1])
near(bond.results[0].dissipation,7.5)
near(bond.R[0][0],-25)
for(const d of [0,1,2])near(torque.R.reduce((a,r)=>a+r[d],0),0)
near(torque.R.reduce((a,r,i)=>{
 const [,y,z]=examples.torque.nodes[i]
 return a+y*r[2]-z*r[1]
},0),-20000)
near(arm.U[4][1],.1*(1-(30/120)**3))
near(arm.results[3].energy,0)
near(tube.U[4][2],-100*120**3/(3*70000*Math.PI*(10**4-8**4)/4))
cases.bolt.steps.frames.forEach(({U},i)=>near(U[1][0],[-.01,-.004,0,.01,-.004,-.01][i]))
near(cases.bolt.results[0].resultants[0].force,4000)
const coarsePress=solve(require('../../src/models/driven-example')(50)),finePress=cases.press
assert(finePress.transient.maxEnergyResidual < coarsePress.transient.maxEnergyResidual/10)
assert(finePress.results[0].contact.every(q=>q.pressure>150&&q.pressure<180))
assert(finePress.results[0].dissipation>300)
assert(finePress.transient.frames.every(f=>f.residual<1e-5))
console.log('Advanced example checks passed for '+Object.keys(cases).length+' models.')
