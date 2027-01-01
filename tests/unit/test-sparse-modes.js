'use strict'
const assert=require('node:assert/strict')
const lib=require('../../src/mechanics/elements')
const beam=require('../../src/models/modal-example')
const {run,example}=require('../../src/studies/sparse-modes')
function near(x,y,tol=1e-8){assert(Number.isFinite(x)&&Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' != '+y)}
function compare(model){
 const direct=lib.solve(model).modal
 const result=run(model,{tolerance:1e-9})
 result.totalMass.forEach((m,i)=>near(m,direct.totalMass[i]))
 result.modes.forEach((mode,i)=>{
  near(mode.eigenvalue,direct.modes[i].eigenvalue)
  assert(mode.residual<=1e-9)
 })
 return {direct,result}
}
const small=compare(beam(8))
small.result.modes.forEach((mode,i)=>{
 mode.effectiveMass.forEach((v,j)=>near(v,small.direct.modes[i].effectiveMass[j],1e-10))
 for(const row of mode.U.slice(0,4))assert(row.every(x=>x===0))
})
const {model,options}=example(),before=structuredClone(model)
assert.throws(()=>lib.solve(model),/256/)
const result=run(model,options)
assert.deepEqual(model,before)
assert.equal(result.summary['Free coordinates'],384)
assert.equal(result.abscissa,'Mode')
assert.equal(result.modes.length,6)
assert.equal(result.U,result.modes[0].U)
assert(result.convergence.at(-1)<=options.tolerance)
assert.throws(()=>run(model,{maxIterations:1}),/did not converge/)
assert.throws(()=>run(model,{subspace:4}),/Subspace/)
// Independent identical axial bars. Each fixed-free eigenvalue is triply
// repeated. Compare cluster sums, since a mode basis within a cluster can rotate.
function bars(nx,copies=3){
 const nodes=[],elements=[],supports=[]
 for(let j=0;j<copies;j++){
  const first=nodes.length,ids=[]
  for(let i=0;i<=nx;i++){
   const id=nodes.push([i,j,0])-1
   if(i){
    ids.push(id)
    elements.push({type:'Truss2',nodes:[id-1,id]})
   }
  }
  supports.push({nodes:[first],values:[0,0,0]},{nodes:ids,values:[null,0,0]})
 }
 return {nodes,elements,supports,props:{E:6,area:1,rho:6},modal:{count:Math.min(6,nx*copies)}}
}
const cluster=compare(bars(16))
for(const start of [0,3]){
 const sum=m=>m.modes.slice(start,start+3).reduce((s,a)=>s+a.effectiveMass[0],0)
 near(sum(cluster.result),sum(cluster.direct))
}
const nx=256
const large=run(bars(nx),{tolerance:1e-8})
assert.equal(large.summary['Free coordinates'],768)
large.modes.forEach(({U,eigenvalue,residual},i)=>{
 const theta=(2*Math.floor(i/3)+1)*Math.PI/(2*nx)
 const exact=6*(1-Math.cos(theta))/(2+Math.cos(theta))
 near(eigenvalue/exact,1)
 assert(residual<=1e-8)
 // Independently integrate the piecewise-linear modal cross mass.
 large.modes.forEach(({U:V},j)=>{
  let cross=0
  for(let k=1;k<U.length;k++)if(k%(nx+1)){
   const a=U[k-1][0],b=U[k][0],c=V[k-1][0],d=V[k][0]
   cross+=2*a*c+a*d+b*c+2*b*d
  }
  near(cross,Number(i===j))
 })
})
const tied=bars(2,1)
tied.modal.count=1
tied.inertia=[{node:1,mass:2}]
tied.equations=[{kind:'linear',terms:[[1,0,1],[2,0,-1]]}]
const tiedMode=compare(tied).result.modes[0]
near(tiedMode.eigenvalue,.6)
near(tiedMode.effectiveMass[0],12.1)
tied.equations[0].value=1
assert.throws(()=>run(tied),/homogeneous/)
const rod=bars(8,1)
assert.throws(()=>run({...rod,props:{...rod.props,rho:0}}),/mass/)
assert.throws(()=>run({...rod,supports:rod.supports.slice(1)}),/stiffness/)
assert.throws(()=>run({...rod,gravity:[0,1,0]}),/modal/)
assert.throws(()=>run(rod,{count:9}),/free coordinates/)
assert.throws(()=>run(rod,{tolerance:0}),/tolerance/)
console.log('Sparse modes passed dense cross-checks, tied inertia, 384-DOF beam, triply repeated analytic modes at 768 free DOFs, mass orthogonality and rejection paths.')
