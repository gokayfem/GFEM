'use strict'
const assert=require('node:assert/strict')
const c=require('../../src/studies/convergence-study')
const rt=require('../../src/models/model').getGFEM()
const run=({model,options},more={})=>c.run(model,{...options,...more},rt)
const time=c.example(),space=c.spatial()
const saved=JSON.stringify([time,space])
const a=run(time),b=run(space)
console.log(a.summary,b.summary)
assert.equal(JSON.stringify([time,space]),saved)
for(const r of [a,b]){
 const s=r.summary
 assert.equal(s.converged,true)
 assert.ok(s.levels>=3&&s.relativeChange<=s.tolerance&&s.estimatedError<=s.tolerance)
 assert.ok(s.observedOrder>1.8&&s.observedOrder<2.2)
 assert.ok(Object.values(r.curves).every(points=>points.length>=2&&points.every(([x,y],i)=>Number.isFinite(y)&&(!i||points[i-1][0]<x))))
}
assert.ok(a.U&&!b.U)
// Uniaxial truss, one free DOF, M=rho*A*L/3, K=EA/L.
// Triangle load is the sum of three ramp responses with slopes +1,-2,+1.
const t=.002,d=.0002,w=10000
const ramp=t=>t<=0?0:t-Math.sin(w*t)/w
const exact=(ramp(t)-2*ramp(t-d)+ramp(t-2*d))/d*.1
assert.ok(Math.abs(a.U[1][0]-exact)<.0005)
const coarse=run(time,{maxLevels:3,tolerance:1e-10})
assert.equal(coarse.summary.converged,false)
assert.ok(coarse.reason&&Math.abs(coarse.U[1][0]-exact)>Math.abs(a.U[1][0]-exact)*5)
const independent=JSON.parse(JSON.stringify(time))
const h=independent.model.transient
h.loadFactors=[h.factors]
h.factors=h.factors.map(()=>0)
assert.deepEqual(run(independent).U,a.U)
// A 20 mm cube, I=20^4/12, strain energy EI*kappa²*L/2.
const energy=.5*70000*20**4/12*(.0005)**2*20
assert.ok(Math.abs(b.summary.strainEnergy/energy-1)<.01)
const short=run(space,{maxLevels:3,tolerance:1e-10})
assert.equal(short.summary.converged,false)
assert.equal(short.summary.elements,64)
assert.ok(Math.abs(short.summary.strainEnergy/energy-1)>.01)
const tension=JSON.parse(JSON.stringify(space))
tension.model.loads=[{kind:'force',group:'Tip',vector:[400,0,0]}]
const patch=run(tension)
assert.ok(patch.summary.converged&&Math.abs(patch.summary.strainEnergy-400*20/70000/2)<1e-10)
assert.throws(()=>run(space,{tolerance:0}),/tolerance/)
assert.throws(()=>run(time,{kind:'space'}),/Hex8|static/)
assert.throws(()=>run(space,{kind:'time'}),/transient/)
const limited=JSON.parse(JSON.stringify(time))
limited.model.transient.factors=Array(5001).fill(1)
const out=run(limited)
assert.ok(!out.summary.converged&&out.summary.levels===2&&out.reason.includes('budget'))
const moving=JSON.parse(JSON.stringify(time))
moving.model.transient.supportFactors=moving.model.transient.factors
assert.throws(()=>run(moving),/Moving supports/)
console.log('Adaptive time and mesh convergence checks passed.')
