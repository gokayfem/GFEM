'use strict'
const assert=require('node:assert/strict')
const S=require('../../src/studies/stability-study')
function near(x,y,r=1e-8){
 assert(Math.abs(x-y)<=r*Math.max(1,Math.abs(y)),x+' versus '+y)
}
function run(c){
 const copy=structuredClone(c)
 const result=S.run(c.model,c.options)
 assert.deepEqual(c,copy)
 return result
}
// Closed-form symmetric equilibrium and derivative from bar strain energy.
const arch=S.example(),a=run(arch)
const [load,k,energy]=Object.values(a.curves)
const L=Math.hypot(100,10),EA=70000*10
for(let i=0;i<load.length;i++){
 const [x,P]=load[i],y=10-x,l=Math.hypot(100,y)
 near(P,2*EA*y*(1/l-1/L))
 near(k[i][1],2*EA*(1/L-100**2/l**3))
 near(energy[i][1],EA*(l-L)**2/L)
}
near(a.summary['First tangent zero · mm'],10-Math.sqrt((100**2*L)**(2/3)-100**2),1e-4)
assert(load[20][1]>0&&load[130][1]<0&&load.at(-1)[1]>0)
near(a.U[1][1],-arch.options.travel)
assert(k[0][1]>0&&k[100][1]<0&&k.at(-1)[1]>0)
// Offset the apex to require actual Newton corrections. Check X equilibrium
// from the final deformed member lengths without accessing solver state.
arch.model.nodes[1][0]=12
const asym=run(arch),u=asym.U[1][0]
assert(Math.abs(u)>1e-3)
function horizontal(dx){
 const span=dx+u
 return EA*span*(1/Math.hypot(dx,10)-1/Math.hypot(span,11))
}
near(horizontal(112)+horizontal(-88),0,3e-7)
function rejected(sample,mutate,pattern){
 const c=sample()
 mutate(c.model,c.options)
 assert.throws(()=>run(c),pattern)
}
rejected(S.example,m=>m.supports.pop(),/fix Z/)
rejected(S.example,(m,o)=>o.node=0,/Release Y/)
rejected(S.example,(m,o)=>o.steps=1,/increments/)
rejected(S.example,m=>m.loads.push({nodes:[1],kind:'nodal',vector:[0,-1]}),/Remove applied loads/)
rejected(S.example,m=>m.supports[0].values[0]=1,/homogeneous/)
rejected(S.example,m=>m.props.eigen=.01,/eigenstrain/)
rejected(S.example,m=>m.transient={},/Unsupported/)
rejected(S.example,(m,o)=>o.method='unknown',/Choose/)
rejected(S.example,(m,o)=>o.force=100,/Unknown option/)
// Pinned Euler-family spectrum and modal shape. Width is the in-plane depth.
const col=S.column(),b=run(col),euler=Math.PI**2*210000*(20*10**3/12)/(1000**2)/1000
for(const [j,q] of b.modes.entries()){
 near(q.multiplier,(j+1)**2*euler,.001)
 assert(q.residual<1e-8)
 for(const [i,row] of q.U.entries()){
  near(Math.abs(row[1]),Math.abs(Math.sin((j+1)*Math.PI*i/12)),1e-7)
  near(row[0],0)
 }
}
near(b.modes[0].multiplier,euler,7e-6)
assert.deepEqual(b.U,b.modes[0].U)
col.model.loads[0].vector[0]=-2000
near(run(col).modes[0].multiplier,b.modes[0].multiplier/2)
for(const e of col.model.elements)e.nodes.reverse()
near(run(col).modes[0].multiplier,b.modes[0].multiplier/2)
col.model.nodes=col.model.nodes.map(([x])=>[0,x,0])
col.model.supports[1].values=[0,null]
col.model.loads[0].vector=[0,-1000]
near(run(col).modes[0].multiplier,b.modes[0].multiplier)
// Clamped-free column. Euler effective length is twice the physical span.
col.model.supports=[{nodes:[0],values:[0,0,null,null,null,0]}]
near(run(col).modes[0].multiplier,euler/4,1e-6)
rejected(S.column,m=>m.loads[0].vector[0]=1000,/Insufficient positive/)
rejected(S.column,m=>m.loads[0].vector[0]=0,/No geometric/)
rejected(S.column,(m,o)=>o.modes=0,/modes/)
rejected(S.column,m=>m.supports=[],/./)
rejected(S.column,m=>m.gravity=[0,-9810,0],/Unsupported/)
console.log('Stability checks passed')

