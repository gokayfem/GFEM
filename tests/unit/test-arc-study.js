'use strict'
const assert=require('node:assert/strict'),arc=require('../../src/studies/arc-study')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(process.argv[2]||require('node:path').join(__dirname,'../../native/gfem.wasm')))
function near(a,b,t=1e-8){assert(Math.abs(a-b)<=t,a+' versus '+b)}
const c=arc.example(),copy=structuredClone(c),frames=[]
const {model:m,options:o}=c
const result=arc.run(m,o,rt,(j,end,get)=>{
 assert.equal(j,frames.length)
 assert.equal(end,o.steps)
 frames.push(get)
})
assert.deepEqual(c,copy)
assert.equal(frames.length,o.steps+1)
assert.deepEqual(frames.at(-1)().U,result.U)
const [path,factors,motion,slope,energy,residuals,arcs]=Object.values(result.curves)
assert.equal(result.summary['Load reversals'],2)
assert.equal(result.summary.Cutbacks,0)
assert(factors[17][1]>.77&&factors[45][1]<.26&&factors[60][1]>.65)
assert(slope[0][1]>0&&slope[30][1]<0&&slope[60][1]>0)
assert(result.summary['Max free residual · N']<5e-8)
assert(result.summary['Max radius error · mm']<1e-10)
// Rescaling the force unit leaves the load factor and displacement unchanged.
const soft=structuredClone(m)
soft.props.E*=1e-12
soft.loads[0].vector[1]*=1e-12
const small=arc.run(soft,{...o,steps:1},rt)
near(small.curves['Load factor'][1][1],factors[1][1])
near(small.curves['Load projection · mm'][1][1],motion[1][1])
// Reassemble in the original node order, independently of compressed indices.
const solid=require('../../src/mechanics/advanced-solids'),hex=require('../../src/mesh/shapes').Hex8
const cells=m.elements.map(({nodes})=>({nodes,local:solid(rt,hex,nodes.map(j=>m.nodes[j]),m.props)}))
const feet=m.supports[0].nodes,crown=m.loads[0].nodes
let last
for(const [j,lambda] of factors){
 const {U}=frames[j](),f=m.nodes.map(()=>[0,0,0])
 const x=crown.reduce((sum,i)=>sum-U[i][1],0)/2
 near(path[j][0],x);near(path[j][1],lambda)
 near(arcs[j][1],j*o.radius)
 if(j){
  assert(x>motion[j-1][1])
  const du=U.flatMap((v,i)=>v.map((a,k)=>a-last[i][k]))
  near(Math.hypot(...du,o.loadScale*(lambda-factors[j-1][1])),o.radius,1e-10)
 }
 last=U
 for(const {nodes,local} of cells){
  const {force}=local.response(nodes.flatMap(i=>U[i].slice(0,3)))
  force.forEach((v,i)=>f[nodes[Math.floor(i/3)]][i%3]+=v)
 }
 near(feet.reduce((sum,i)=>sum+f[i][1],0),100*lambda,1e-6)
 for(const i of feet)near(Math.hypot(...U[i]),0)
 for(const i of crown){
  near(U[i][0],0);near(U[i][2],0)
  f[i][1]+=25*lambda
 }
 const free=f.flatMap((v,i)=>feet.includes(i)?[]:crown.includes(i)?[v[1]]:v)
 near(Math.hypot(...free),residuals[j][1],1e-10)
 assert(Math.hypot(...free)<5e-8)
 if(j>=2&&j<=o.steps-2){
  const diff=a=>(a[j-2][1]-8*a[j-1][1]+8*a[j+1][1]-a[j+2][1])/(12*o.radius)
  near(diff(factors),slope[j][1],2e-5)
  near(diff(energy),lambda*50*diff(motion),.001)
 }
}
// A one-DOF tetrahedron provides an analytic load and normalized tangent.
// The large predictor in the second run inverts the cell, requiring a retry.
const tet={nodes:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],elements:[{nodes:[0,1,2,3],type:'Tet4'}],
 props:{E:100,nu:.25,hyperelastic:true},supports:[{nodes:[0,1,3],values:[0,0,0]},{nodes:[2],values:[0,null,0]}],
 loads:[{kind:'nodal',nodes:[2],vector:[0,-1,0]}]}
for(const [radius,steps,loadScale,cuts] of [[.04,10,.02,0],[1.2,1,.001,1]]){
 const r=arc.run(tet,{radius,steps,loadScale},rt)
 assert.equal(r.summary.Cutbacks,cuts)
 near(r.curves['Accumulated arc · mm'].at(-1)[1],radius*steps/2**cuts)
 r.curves['Equilibrium path'].forEach(([x,p],j)=>{
  const l=1-x,a=Math.log(l),k=40*(1+(2-a)/l**2)/6
  near(p,40*((1-a)/l-l)/6)
  near(r.curves['Factor derivative · 1/mm'][j][1],k/Math.hypot(1,k*loadScale))
 })
}
function reject(edit,pattern){
 const {model,options}=arc.example()
 edit(model,options)
 assert.throws(()=>arc.run(model,options,rt),pattern)
}
reject(m=>delete m.props.hyperelastic,/neo-Hookean/)
reject(m=>m.mode='stress',/solid mode/)
reject(m=>m.gravity=[0,-1,0],/Unsupported field gravity/)
reject(m=>m.equations=[],/Unsupported field equations/)
reject(m=>m.supports=[],/Singular/)
reject(m=>m.supports[1].values[1]=1,/homogeneous/)
reject(m=>m.loads[0].nodes=[0],/nonzero/)
reject((m,o)=>o.loadScale=0,/positive/)
reject((m,o)=>o.radius=Infinity,/positive/)
reject((m,o)=>o.steps=.5,/increments/)
console.log('Arc length passed. Two folds, signed tangent, equilibrium, work, spherical constraint and cutback checked.')
