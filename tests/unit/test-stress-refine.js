'use strict'
const assert=require('node:assert/strict')
const {example,refine}=require('../../src/mesh/stress-refine'),lib=require('../../src/mechanics/elements')
const near=(x,y)=>assert(Math.abs(x-y)<1e-8*Math.max(1,Math.abs(y)),x+' vs '+y)
function checkMesh(m,r){
 let volume=0
 for(const e of m.elements){
  const [a,b,c,d]=e.nodes.map(i=>m.nodes[i])
  const [[x,y,z],[u,v,w],[l,h,n]]=[b,c,d].map(p=>p.map((q,j)=>q-a[j]))
  const V=(x*(v*n-h*w)+y*(w*l-u*n)+z*(u*h-v*l))/6
  assert(V>0)
  volume+=V
 }
 near(volume,32000)
 const top=lib.topology(m)
 for(const {inds} of top.bounds.values()){
  assert([[0,80],[-10,10],[-10,10]].some((limits,k)=>limits.some(x=>inds.every(i=>m.nodes[i][k]===x))),'internal crack')
 }
 for(const [name,x] of [['Root',0],['Tip',80]]){
  const faces=[...top.bounds.values()].filter(({inds})=>inds.every(i=>m.nodes[i][0]===x))
  near(faces.reduce((sum,f)=>sum+lib.area(top,f),0),400)
  assert.equal(faces.length,m.groups[name].length)
  for(const f of m.groups[name])for(const i of f)assert.equal(m.nodes[i][0],x)
 }
 for(const [i,[x]] of m.nodes.entries())assert.deepEqual(r.fixed[i].slice(0,3),Array(3).fill(x===0?1:0))
}
function totals(m,r){
 const sum=Array(6).fill(0)
 r.f.forEach(([u,v,w],i)=>{
  const [x,y,z]=m.nodes[i]
  ;[u,v,w,y*w-z*v,z*u-x*w,x*v-y*u].forEach((q,j)=>sum[j]+=q)
 })
 return sum
}
const m=example(),r=lib.solve(m),snapshot=structuredClone(m)
const first=refine(m,r)
assert.deepEqual(snapshot,m)
assert.deepEqual(first,refine(m,r))
assert.equal(first.marked,39)
assert.equal(first.splitEdges,9)
assert.equal(first.affected,54)
assert.equal(first.model.elements.length,246)
near(first.maxIndicator,8.6870943963)
assert(lib.solve(first.model).energy>r.energy)
for(const load of [m.loads[0],{group:'Tip',kind:'pressure',value:3},{group:'Tip',kind:'traction',vector:[1,2,3]}]){
 let model=example()
 model.loads=[load]
 model.materials={steel:model.props}
 delete model.props
 for(const e of model.elements)e.material='steel'
 const initial=totals(model,lib.solve(model))
 for(let i=0;i<3;i++){
  const solution=lib.solve(model)
  checkMesh(model,solution)
  totals(model,solution).forEach((q,j)=>near(q,initial[j]))
  if(i===2)break
  const step=refine(model,solution,{fraction:1,metric:'stress'})
  near(step.maxIndicator,Math.max(...solution.results.map(e=>e.peak)))
  model=step.model
  assert(model.elements.every(e=>e.material==='steel'))
 }
 assert(model.groups.Root.length>8&&model.groups.Tip.length>8)
}
// On a thin Tet4 far from the origin, rounding the midpoint of edge 0-1
// down by half a ULP adds 1/7 to the volume even with two positive children.
{
 const z=2**25,ulp=2**-27
 const thin={nodes:[[0,0,z],[100,0,z+ulp],[20,40,z],[50,0,z+4*ulp]],
  elements:[{type:'Tet4',nodes:[0,1,2,3]}],props:{E:210000,nu:.3},
  groups:{Base:[[0,1,2]],Tip:[[1,2,3]]},supports:[{group:'Base',values:[0,0,0]}],
  loads:[{kind:'pressure',group:'Tip',value:2}]}
 const solved=lib.solve(thin)
 assert.throws(()=>refine(thin,solved,{metric:'stress'}),/precision/)
 for(const p of thin.nodes)p[2]-=z
 const centered=lib.solve(thin),step=refine(thin,centered,{metric:'stress'})
 assert.deepEqual(step.model.nodes[4],[50,0,ulp/2])
 near(lib.solve(step.model).energy/centered.energy,1)
 // The same rounding is harmless when the cell is thick enough.
 thin.nodes=[[0,0,z],[100,0,z+ulp],[20,40,z],[50,0,z+50]]
 assert.equal(refine(thin,lib.solve(thin),{metric:'stress'}).model.elements.length,2)
}
for(const fraction of [NaN,0,-1,1.1,'0.5'])assert.throws(()=>refine(m,r,{fraction}),/fraction/)
assert.throws(()=>refine(m,r,{metric:'energy'}),/ranking/)
assert.throws(()=>refine(first.model,r),/Solve/)
assert.throws(()=>refine(m,{...r,results:r.results.map(()=>({peak:1}))}),/stress jump/)
assert.throws(()=>refine(m,{...r,results:r.results.map(()=>({peak:NaN}))}),/invalid element/)
for(const change of [
 {gravity:[0,0,-1]},{steps:{}},{modal:{}},{equations:[]},{obstacles:[]},{transient:{}},
 {props:{...m.props,plastic:{yield:20,H:0}}},
 {loads:[{kind:'nodal',nodes:[0],vector:[1]}]},
 {supports:[{nodes:[0],values:[0,0,0]}]},
 {loads:[{kind:'pressure',group:'Tip',value:1,linear:[1,0,0,0]}]},
 {groups:{...m.groups,Inside:[[0,12,13]]}},
 {groups:{...m.groups,Double:[m.groups.Tip[0],m.groups.Tip[0]]}},
 {elements:[{type:'Hex8'}]},
 {elements:m.elements.map(e=>({...e,nodes:[e.nodes[1],e.nodes[0],...e.nodes.slice(2)]}))}
])assert.throws(()=>refine({...m,...change},r))
console.log('Tet4 stress refinement passed')
