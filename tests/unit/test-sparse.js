'use strict'
const assert=require('node:assert/strict')
const {solve,types}=require('../../src/mechanics/elements')
const example=require('../../src/models/element-examples')
const makeSparse=require('../../src/solver/sparse')

function close(x,y,label,tol=1e-7){
 assert(Number.isFinite(x)&&Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),label+' '+x+' vs '+y)
}
let cases=0
function parity(m){
 const a=solve({...m,solver:'band'}),b=solve({...m,solver:'sparse'})
 assert.equal(a.solver.method,'band')
 assert.equal(b.solver.method,'sparse')
 assert.equal(a.solver.free,b.solver.free)
 assert.deepEqual(a.fixed,b.fixed)
 assert.deepEqual(a.f,b.f)
 close(b.energy,a.energy,m.name+' energy')
 for(const field of ['U','R'])a[field].forEach((v,i)=>v.forEach((x,j)=>
  close(b[field][i][j],x,m.name+' '+field+' '+i+','+j)))
 a.results.forEach((e,i)=>{
  close(b.results[i].energy,e.energy,m.name+' element energy')
  e.samples.forEach((q,j)=>q.forEach((x,k)=>
   close(b.results[i].samples[j][k],x,m.name+' sample '+i+','+j+','+k)))
 })
 cases++
 return b
}
for(const type of [...Object.keys(types),'Mixed']){
 for(const mode of types[type]?.dim===2?['stress','strain','axisym']:['stress'])
  parity(example(type,mode))
}
parity(require('../../examples/tube.json'))
const lug=parity(require('../../examples/lug.json'))
assert(lug.solver.entries<lug.nd*lug.width)

// Independent SciPy SuperLU solution of the 496-cell quadratic tetrahedral lug.
const fine=require('../../examples/lug-fine.json')
assert.throws(()=>solve({...fine,solver:'band'}),/Band solver capacity/)
const r=solve(fine)
assert.equal(r.solver.method,'sparse')
assert.equal(r.nd,3174)
assert.equal(r.solver.free,2817)
close(Math.max(...r.U.map(v=>Math.hypot(...v))),.012923823986750953,'max motion',1e-11)
close(r.energy,95.44003388604543,'energy',1e-10)
close(r.R.reduce((sum,v)=>sum+v[2],0),-16958.732128490778,'reaction',1e-10)
assert(r.residual<1e-7)

// Uniform thermal expansion with a translated origin and three roller planes.
const m=structuredClone(require('../../src/models/advanced-examples').ortho)
m.props={E:70000,nu:.3,eigen:.00013}
m.loads=[]
m.supports[0].values[0]=-.03
const hot=parity(m)
m.nodes.forEach((p,i)=>p.forEach((x,j)=>
 close(hot.U[i][j],x*m.props.eigen-(j===0?.03:0),'free expansion',1e-11)))
close(hot.energy,0,'free expansion energy',1e-10)
m.supports=[{nodes:m.nodes.map((_,i)=>i),values:[-.03,0,0]}]
const fixed=solve({...m,solver:'sparse'})
assert.deepEqual(fixed.solver,{method:'prescribed',entries:0,free:0})
fixed.U.forEach(u=>assert.deepEqual(u.slice(0,3),[-.03,0,0]))
assert(fixed.energy>0)
assert.throws(()=>solve({...m,solver:'sparse',supports:[]}),/Singular stiffness/)
assert.throws(()=>solve({...m,solver:'unknown'}),/solver/)
for(const i of [-1,.5,2,NaN])assert.throws(()=>makeSparse(2,[[i]]),/DOF index/)
assert.throws(()=>makeSparse(120001,[]),/limits/)
assert.throws(()=>makeSparse(2,[[0],[1]]).add(0,1,1),/outside sparse pattern/)
console.log('Sparse direct passed',cases,'band comparisons, refined lug, prescribed motion and rejection checks.')
