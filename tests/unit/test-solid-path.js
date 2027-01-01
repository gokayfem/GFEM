'use strict'
const assert=require('node:assert/strict'),S=require('../../src/studies/solid-path')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(process.argv[2]||require('node:path').join(__dirname,'../../native/gfem.wasm')))
function near(a,b,t=1e-7){assert(Math.abs(a-b)<=t,a+' versus '+b)}
const c=S.example(),copy=structuredClone(c),frames=[]
const result=S.run(c.model,c.options,rt,(x,end,get)=>{
 near(end,15)
 const {U}=get()
 for(const i of c.options.nodes)near(U[i][1],-x)
 frames.push(U)
})
assert.deepEqual(c,copy)
assert.equal(frames.length,61)
assert.deepEqual(frames.at(-1),result.U)
const [P,K,W]=Object.values(result.curves)
assert(P[17][1]>77&&P[47][1]<26&&P[60][1]>50)
assert(K[0][1]>0&&K[32][1]<-10&&K[60][1]>0)
assert(result.summary['Max free residual · N']<1e-6)
near(result.summary['Tangent zero 1 · mm'],4.37,.01)
near(result.summary['Tangent zero 2 · mm'],11.75,.01)
// Even where the product of adjacent slopes underflows, the sign changes persist.
const soft=structuredClone(c.model)
soft.props.E*=1e-170
const tiny=S.run(soft,c.options,rt)
for(const key of ['Tangent zero 1 · mm','Tangent zero 2 · mm'])near(tiny.summary[key],result.summary[key])
// Check both derivatives on the rising, falling and recovering branches.
function derivative(y,i){
 return (y[i-2][1]-8*y[i-1][1]+8*y[i+1][1]-y[i+2][1])/(12*.25)
}
for(let i=2;i<P.length-2;i++){
 near(derivative(P,i),K[i][1],.001)
 near(derivative(W,i),P[i][1],.001)
}
// Independently scatter forces in input node order and check support balance.
const solid=require('../../src/mechanics/advanced-solids'),hex=require('../../src/mesh/shapes').Hex8
const cells=c.model.elements.map(({nodes})=>({nodes,local:solid(rt,hex,nodes.map(j=>c.model.nodes[j]),c.model.props)}))
for(const step of [12,32,56]){
 const f=c.model.nodes.map(()=>[0,0,0]),U=frames[step]
 for(const {local,nodes} of cells){
  const {force}=local.response(nodes.flatMap(j=>U[j].slice(0,3)))
  force.forEach((v,i)=>f[nodes[Math.floor(i/3)]][i%3]+=v)
 }
 const feet=c.model.supports[0].nodes
 near(feet.reduce((sum,i)=>sum+f[i][1],0),P[step][1],1e-6)
 f.forEach((v,i)=>{if(!feet.includes(i)&&!c.options.nodes.includes(i))near(Math.hypot(...v),0,1e-6)})
}
// Coarser output intervals and a different factorization trace the same branch.
const sparse=S.run({...c.model,solver:'sparse'},{...c.options,steps:30},rt)
Object.values(sparse.curves).forEach((curve,j)=>curve.forEach(([,v],i)=>near(v,[P,K,W][j][2*i][1],1e-6)))
// Homogeneous compression, det F = stretch. Reference area is 1/2.
const tet={nodes:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],elements:[{nodes:[0,1,2,3],type:'Tet4'}],
 props:{E:100,nu:.25,hyperelastic:true},supports:[{nodes:[0,1,3],values:[0,0,0]},{nodes:[2],values:[0,null,0]}],loads:[]}
const [load,tangent,energy]=Object.values(S.run(tet,{nodes:[2],travel:.4,steps:8},rt).curves)
load.forEach(([x,p],i)=>{
 const l=1-x,a=Math.log(l)
 near(p,40*((1-a)/l-l)/6)
 near(tangent[i][1],40*(1+(2-a)/l**2)/6)
 near(energy[i][1],20*(l*l-1-2*a+a*a)/6)
})
function reject(edit,pattern){
 const {model,options}=S.example()
 edit(model,options)
 assert.throws(()=>S.run(model,options,rt),pattern)
}
reject(m=>delete m.props.hyperelastic,/neo-Hookean/)
reject(m=>m.mode='axisym',/solid mode/)
reject(m=>m.gravity=[0,-1,0],/Unsupported field gravity/)
reject(m=>m.equations=[],/Unsupported field equations/)
reject(m=>m.loads.push({}),/applied loads/)
reject((m,o)=>o.nodes.push(o.nodes[0]),/unique/)
reject((m,o)=>o.nodes=[0],/Conflicting/)
reject((m,o)=>o.steps=1,/increments/)
reject((m,o)=>o.travel=0,/positive/)
console.log('Solid path passed. Peak, unloading, recovery, free equilibrium, energy and consistent tangent checked.')
