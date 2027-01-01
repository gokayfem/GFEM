'use strict'
const assert=require('node:assert/strict')
const {solve}=require('../../src/mechanics/elements')
const beam=require('../../src/models/modal-example')
function close(x,y,tol=1e-11){assert(Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' != '+y)}
function rods(){
 return {nodes:[[0,0,0],[1,0,0],[2,0,0]],props:{E:6,area:1,rho:6},
  elements:[[0,1],[1,2]].map(nodes=>({type:'Truss2',nodes})),
  supports:[{nodes:[0],values:[0,0,0]},{nodes:[1,2],values:[null,0,0]}],modal:{count:2}}
}
// K = 6 [2 -1; -1 1], M = [4 1; 1 2].
const {modal,residual}=solve(rods())
assert(residual<1e-12)
assert.equal(modal.free,2)
modal.totalMass.forEach(x=>close(x,12))
const [a,b]=modal.modes
close(a.eigenvalue,(30-Math.sqrt(648))/7)
close(b.eigenvalue,(30+Math.sqrt(648))/7)
for(const mode of modal.modes){
 const [zero,x,y]=mode.U.map(row=>row[0])
 close(zero,0)
 close(2*Math.PI*mode.frequency,Math.sqrt(mode.eigenvalue))
 close(mode.effectiveMass[0],(6*x+3*y)**2)
 close(mode.effectiveMass[1],0)
 close(mode.effectiveMass[2],0)
 for(const other of modal.modes){
  const [,u,v]=other.U.map(row=>row[0])
  close(x*(4*u+v)+y*(u+2*v),Number(mode===other))
 }
}
const tied=rods()
tied.modal.count=1
tied.equations=[{kind:'linear',terms:[[1,0,1],[2,0,-1]]}]
tied.inertia=[{node:1,mass:2}]
const mode=solve(tied).modal.modes[0]
close(mode.eigenvalue,6/10)
close(mode.U[1][0],mode.U[2][0])
close(mode.effectiveMass[0],121/10)
const solid=solve(beam())
assert.equal(solid.modal.free,96)
assert(solid.residual<1e-8)
for(const total of solid.modal.totalMass)close(total,120*24*16*7.85e-9)
for(const r of solid.modal.modes)for(const u of r.U.slice(0,4))assert(u.every(x=>x===0))
for(const change of [
 {modal:null},{modal:{count:0}},{modal:{count:33}},{modal:{count:3}},{modal:{count:1,damping:.1}},
 {steps:{}},{transient:{}},{gravity:[0,0,1]},{solver:'multiplier'},{loads:[{}]}
])assert.throws(()=>solve({...rods(),...change}),/modal/i)
assert.throws(()=>solve(beam(22)),/256/)
assert.throws(()=>solve({...rods(),supports:[]}),/stiffness/)
assert.throws(()=>solve({...rods(),props:{...rods().props,rho:0}}),/mass/)
tied.equations[0].value=1
assert.throws(()=>solve(tied),/homogeneous/)
console.log('Modal frequencies, orthogonality, effective mass, equations, inertia and limits passed.')
