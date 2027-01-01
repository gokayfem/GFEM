'use strict'
const assert=require('node:assert/strict')
const {example,quadratic,run}=require('../../src/studies/solid-buckling')
const near=(x,y,tol=1e-8)=>assert.ok(Math.abs(x/y-1)<tol,x+' vs '+y)
const {model:m,options}=example(),copy=structuredClone(m)
const result=run(m,options)
assert.deepEqual(m,copy)
assert.equal(result.modes.length,3)
assert.deepEqual(result.U,result.modes[0].U)
for(const [i,mode] of result.modes.entries()){
 assert.ok(mode.residual<1e-7)
 assert.ok(mode.multiplier>(result.modes[i-1]?.multiplier??0))
 near(Math.max(...mode.U.map(v=>Math.hypot(...v))),1)
 for(const v of mode.U.slice(0,4))assert.ok(v.every(x=>x===0))
}
const first=model=>run(model).modes[0].multiplier
const scaled=structuredClone(m)
scaled.loads[0].vector[0]*=2
near(first(scaled),result.modes[0].multiplier/2)
// A general rotation produces all three global shear stresses.
const rotate=([x,y,z])=>[(2*x-2*y+z)/3,(x+2*y+2*z)/3,(-2*x-y+2*z)/3]
const rotated=structuredClone(m)
rotated.nodes=m.nodes.map(rotate)
rotated.loads[0].vector=rotate(m.loads[0].vector)
near(first(rotated),result.modes[0].multiplier)

// In the axial-only subspace K has E times the integrated axial
// gradient product plus nonnegative shear terms. Uniform shortening
// attains the lower bound E / compression on the Rayleigh quotient.
const axial=structuredClone(m)
axial.props.nu=0
axial.supports.push({nodes:axial.nodes.map((_,i)=>i),values:[null,0,0]})
near(first(axial),210000*16*10/1000)
axial.loads[0].vector[0]=1000
assert.throws(()=>first(axial),/positive load/)

// Clamped-free Euler load for the weak axis, expressed in kN.
const column=require('../../src/models/modal-example')
function bending(nx){
 const beam=column(nx)
 delete beam.modal
 beam.nodes=m.nodes.slice(0,4*(nx+1)).map(([x,y,z])=>[x*16/nx,y,z])
 beam.props.nu=0
 beam.loads=[{kind:'nodal',nodes:[0,1,2,3].map(i=>4*nx+i),vector:[-250,0,0]}]
 return first(beam)
}
const coarse=bending(8),fine=bending(16)
const euler=Math.PI**2*210000*(16*10**3/12)/(4*120**2*1000)
assert.ok(coarse>fine&&fine>euler&&fine<1.35*euler)
const {model:q,options:qo}=quadratic()
const qr=run(q,qo)
assert.equal(qr.summary['Free coordinates'],216)
assert.equal(qr.modes.length,3)
for(const [i,mode] of qr.modes.entries()){
 near(mode.multiplier,[48.89070385,123.52769346,428.27456467][i])
 assert.ok(mode.residual<1e-7)
 for(const id of q.supports[0].nodes)assert.ok(mode.U[id].every(x=>x===0))
}
const tilted=structuredClone(q)
tilted.nodes=q.nodes.map(rotate)
tilted.loads[0].vector=rotate(q.loads[0].vector)
near(first(tilted),qr.modes[0].multiplier)
q.props.nu=0
const hex20=first(q)
near(hex20,euler,.005)
q.supports.push({nodes:q.nodes.map((_,i)=>i),values:[null,0,0]})
near(first(q),210000*16*10/1000)
assert.throws(()=>first({...q,mode:'stress'}),/solid mode/)
assert.throws(()=>first({...q,equations:[]}),/Unsupported field/)
assert.throws(()=>first({...q,props:{...q.props,eigen:.001}}),/eigenstrain/)
assert.throws(()=>first({...q,elements:[{type:'Hex27'}]}),/Hex8 or Hex20/)
assert.throws(()=>run(m,{modes:0}),/1–12/)
assert.throws(()=>first({...m,props:{...m.props,bbar:true}}),/fully integrated/)
assert.throws(()=>first({...m,loads:[]}),/dead loads/)
assert.throws(()=>first({...m,loads:[{kind:'nodal',nodes:[0],vector:[-1000,0,0]}]}),/No geometric stiffness/)
assert.throws(()=>first({...m,gravity:[0,-1,0]}),/Unsupported field gravity/)
assert.throws(()=>first({...m,loads:[...m.loads,{...m.loads[0],vector:[1000,0,0]}]}),/No geometric stiffness/)
assert.throws(()=>first({...m,supports:[{nodes:[0],values:[1]}]}),/homogeneous/)
console.log('Solid buckling checks passed',{coarse,fine,hex20,euler})
