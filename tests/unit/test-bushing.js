'use strict'
const assert=require('node:assert/strict')
const {solve,types,topology}=require('../../src/mechanics/elements')
const rt=require('../../src/models/model').getGFEM()
const example=()=>require('../../src/models/element-examples')('Bushing2')
const close=(a,b)=>assert(Math.abs(a-b)<1e-9*Math.max(1,Math.abs(b)),a+' != '+b)
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const add=(a,b)=>a.map((v,i)=>v+b[i])
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const X=[[4,-2,9],[-5,8,7]]
const props={dir:[1,2,3],ref:[-3,1,1],kt:[40,70,30],kr:[220,180,130]}
const b=types.Bushing2.make(X,props,rt)
const rot=[-.013,.021,.014]
const rigid=X.flatMap(x=>[...add([.14,-.26,.17],cross(rot,x)),...rot])
close(b.energy(rigid),0)
Object.values(b.resultants(rigid)[0]).forEach(v=>close(v,0))

// Superpose rigid motion on arbitrary deformation. Nodal forces and
// couples must balance about the global origin, including both offsets.
const u=[.04,.2,.1,.01,.06,-.03,-.3,.2,-.6,.024,.015,.013]
const f=u.map((_,i)=>dot(u,b.k.subarray(i*12,i*12+12)))
close(b.energy(u),b.energy(add(u,rigid)))
close(2*b.energy(u),dot(u,f))
add(f.slice(0,3),f.slice(6,9)).forEach(v=>close(v,0))
const moments=X.map((x,i)=>add(cross(x,f.slice(6*i,6*i+3)),f.slice(6*i+3,6*i+6)))
add(...moments).forEach(v=>close(v,0))

// Coincident nodes with local x along global y and local y along z.
const m=example()
m.nodes[1]=m.nodes[0].slice()
m.props={...props,dir:[0,2,0],ref:[0,0,3]}
m.loads[0].vector=[3,4,7,13,22,18]
const s=solve(m)
s.U[1].forEach(v=>close(v,.1))
const result=s.results[0].resultants[0]
for(const [key,value] of Object.entries({Fx:4,Fy:7,Fz:3,Mx:22,My:18,Mz:13}))close(result[key],value)
const mass=require('../../src/solver/mass')(topology(m).cells[0],m.nodes)
assert.deepEqual(mass,new Float64Array(144))
const inertia=[{node:1,mass:1,rotary:[1,2,3]}]
const dyn=solve({...m,inertia,transient:{dt:.001,factors:[1,1,1]}})
close(dyn.transient.frames[0].A[1][3],13)
close(dyn.transient.frames[0].A[1][5],6)
const {modal}=solve({...m,inertia,loads:[],modal:{count:6}})
modal.modes.forEach(({eigenvalue},i)=>close(eigenvalue,[30,40,60,70,110,130][i]))

for(const invalid of [{kt:[1,2]},{kr:[1,0,1]},{dir:[1,0,0],ref:[3,0,0]},{k:1}]){
 const t=example()
 t.elements[0].props=invalid
 assert.throws(()=>solve(t),/array|invalid|parallel|inactive/)
}
console.log('Bushing rigid motion, virtual work, equilibrium, local axes and inertia passed')
