'use strict'
const assert=require('node:assert/strict')
const solve=require('../../src/solver/transient')
const mechanicalSystem=require('../../src/solver/system')
const rt=require('../../src/models/model').getGFEM()
const row=x=>[x,0,0,0,0,0]
const close=(x,y,tol=1e-9)=>assert(Math.abs(x-y)<tol,x+' != '+y)
const dt=.002,factors=Array(501).fill(1)
function run(p={},force=0,mass=[2,1,1,2]){
 const index=[[0,-1,-1,-1,-1,-1],[1,-1,-1,-1,-1,-1]]
 const ctx={
  n:2,w:2,m:{transient:{dt,factors,...p},solver:'band'},rt,index,
  cells:[{h:[0,1],local:{k:Float64Array.of(8,-8,-8,8)}}],
  d:Float64Array.of(1,0),fixed:Uint32Array.of(1,0),
  b:new Float64Array(2),f:Float64Array.of(0,force),mass:[Float64Array.from(mass)],
  expand:x=>Array.from(x,row)
 }
 return solve({...ctx,...mechanicalSystem(ctx)})
}
const rest=Array(factors.length).fill(0)
const free=run({supportFactors:rest,displacement:[row(0),row(1)]})
const forced=run({supportFactors:rest},8)
for(const solution of [free,forced]){
 const {frames,maxEnergyResidual}=solution.transient
 assert(maxEnergyResidual<1e-10)
 for(const {time:t,U,V,A} of frames){
  const sign=solution===free?1:-1
  close(U[1][0],sign*Math.cos(2*t)+(sign<0?1:0),3e-6)
  close(V[1][0],-2*sign*Math.sin(2*t),6e-6)
  close(A[1][0],-4*sign*Math.cos(2*t),12e-6)
 }
}
close(forced.lastF[1],8)
close(forced.extraInternal[1]+8*forced.u[1],8)
// Prescribe x=t^2 at the base. A rigid translation requires
// [2 1; 1 2]*[2;2] plus mass-proportional damping on both rows.
const samples=factors.map((_,j)=>(dt*j)**2)
const moving=run({supportFactors:samples,alpha:.5,beta:.03,factors:factors.map((_,j)=>1+.5*j*dt)},6)
for(const {U,V,A,R,time:t} of moving.transient.frames){
 close(U[1][0],t*t)
 close(V[1][0],2*t)
 close(A[1][0],2,1e-5)
 close(R[0][0],6+3*t,1e-5)
}
const end=moving.transient.frames.at(-1)
close(end.dissipated,4-dt*dt)
assert(moving.transient.maxEnergyResidual<1e-9)
const damped=run({supportFactors:rest,beta:.1,velocity:[row(0),row(2)]})
assert(damped.transient.frames.at(-1).dissipated>0)
assert(damped.transient.maxEnergyResidual<1e-10)
for(const p of [{dt:0},{alpha:-1},{beta:NaN},{extra:0},{factors:[0]},{factors:[0,null]},{velocity:[row(1)]},{supportFactors:[0]},{displacement:[row(0),row(1)]}])
 assert.throws(()=>run(p),/Transient/)
assert.throws(()=>run({},0,[1,0,0,0]),/positive definite mass/)

// A unit-length truss reproduces the two-coordinate system above.
const model={
 nodes:[[0,0,0],[1,0,0]],elements:[{type:'Truss2',nodes:[0,1],props:{E:8,area:1,rho:6}}],
 supports:[{nodes:[0],values:[1,0,0]},{nodes:[1],values:[null,0,0]}],
 loads:[{kind:'nodal',nodes:[1],vector:[6,0,0]}],
 transient:{dt,supportFactors:samples,alpha:.5,beta:.03,factors:factors.map((_,j)=>1+.5*j*dt)}
}
const result=require('../../src/mechanics/elements').solve(model,rt)
close(result.U[1][0],1)
close(result.R[0][0],9,1e-5)
close(result.f[1][0],9)
close(result.residual,0)
close(result.transient.frames.at(-1).work,end.work)

// A fixed support cannot carry an independent initial velocity. Otherwise
// Newmark generates alternating velocities and increasing accelerations.
assert.throws(()=>run({supportFactors:rest,velocity:[row(1),row(0)]}),/initial velocity/)
assert.throws(()=>run({supportFactors:samples,velocity:[row(1),row(0)]}),/initial velocity/)
const ramp=factors.map((_,j)=>dt*j)
const compatible=run({supportFactors:ramp,velocity:[row(1),row(0)]})
close(compatible.transient.frames.at(-1).V[0][0],1)
// Inspection must catch invalid initial data without advancing an impact.
const lib=require('../../src/mechanics/elements')
const impact=require('../../examples/impact.json')
const initialCase=patch=>({...impact,transient:{...impact.transient,...patch}})
assert.equal(lib.inspect(impact).study,'Transient')
for(const [patch,reason] of [
 [{velocity:[[0,1,0,0,0,0]]},/initial velocity conflicts/],
 [{factors:[0,0],supportFactors:[-1e308,1e308]},/non-finite initial support rate/],
 [{displacement:[[0,0,1,0,0,0]]},/initial displacement conflicts/],
 [{velocity:[]},/row for every node/],
 [{velocity:[[1,0,0]]},/six components/],
 [{velocity:[[1,0,0,0,1,0]]},/inactive velocity/],
 [{displacement:[row(Infinity)]},/invalid or inactive displacement/]
]){
 const m=initialCase(patch)
 for(const check of [lib.solve,lib.inspect])assert.throws(()=>check(m),reason)
}
const movingBase={...initialCase({dt,factors,supportFactors:ramp,velocity:[[0,1,0,0,0,0]]}),
 supports:[{nodes:[0],values:[null,1,0]}]}
assert.equal(lib.inspect(movingBase).factor,null)
close(lib.solve(movingBase).transient.frames[0].V[0][1],1)
console.log('Transient oscillators, moving supports, Rayleigh damping, work and validation passed.')
