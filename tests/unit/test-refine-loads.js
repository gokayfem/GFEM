'use strict'
const assert=require('node:assert/strict')
const {example,refine}=require('../../src/mesh/stress-refine')
const {solve}=require('../../src/mechanics/elements')
const reactions=require('../../src/project/reactions')
const near=(x,y)=>assert(Math.abs(x-y)<1e-7*Math.max(1,Math.abs(y)),x+' vs '+y)

// Three triangles with area 50 each and combined centroid (80,-40/9,-20/9).
// Reverse a group triangle to check that pressure follows the solid normal.
for(const [load,force] of [
 [{kind:'force',vector:[2,-7,13]},[2,-7,13]],
 [{kind:'pressure',value:3},[-450,0,0]],
 [{kind:'traction',vector:[1,2,-3]},[150,300,-450]]
]){
 let m=example()
 m.solver='sparse'
 m.groups.Patch=m.groups.Tip.slice(0,3).map(f=>f.slice())
 m.groups.Patch[1].reverse()
 m.loads=[{...load,group:'Patch'}]
 m.supports=[{group:'Root',values:[.001,null,null]},{group:'Root',values:[null,0,0]}]
 m.materials={left:{nu:.25},right:{nu:.3}}
 for(const e of m.elements){
  const x=Math.min(...e.nodes.map(i=>m.nodes[i][0]))
  e.material=x<40?'left':'right'
  e.props={E:90000+1000*x}
 }
 const [a,b,c]=force
 const expected=[a,b,c,(-40*c+20*b)/9,-20*a/9-80*c,80*b+40*a/9]
 for(let pass=0;pass<4;pass++){
  const r=solve(m)
  assert.equal(r.solver.method,'sparse')
  const {applied,support}=reactions(m,r).balance
  expected.forEach((v,i)=>{near(applied[i],v);near(support[i],-v)})
  m.nodes.forEach(([x],i)=>{
   assert.deepEqual(r.fixed[i].slice(0,3),Array(3).fill(x===0?1:0))
   if(x===0)near(r.U[i][0],.001)
  })
  for(const e of m.elements){
   const x=Math.floor(e.nodes.reduce((s,i)=>s+m.nodes[i][0],0)/40)*10
   assert.equal(e.material,x<40?'left':'right')
   assert.equal(e.props.E,90000+1000*x)
  }
  if(pass<3)m=refine(m,r,{fraction:pass===2?.17:1,metric:pass===2?'jump':'stress'}).model
 }
 assert(m.groups.Root.length>8&&m.groups.Patch.length>3)
}

// Synthetic rankings isolate mesh validation from the numerical solver.
function checkInvalid(nodes,cells,pattern){
 const elements=cells.map(nodes=>({type:'Tet4',nodes}))
 const m={nodes,elements,props:{E:1000,nu:.3}}
 const r={U:nodes.map(()=>[0,0,0]),results:elements.map(()=>({peak:1}))}
 assert.throws(()=>refine(m,r,{metric:'stress'}),pattern)
}
const tetra=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],cell=[0,1,2,3]
checkInvalid(tetra,[cell,[1,2,0,3]],/Duplicate/)
checkInvalid([...tetra,[-1,0,0],[0,-1,0],[0,0,-1]],[cell,[0,5,4,6]],/manifold/)
// Hanging midpoint on only one side of the shared triangle.
checkInvalid([...tetra,[0,0,-1],[.5,0,0]],[cell,[0,2,5,4],[5,2,1,4]],/manifold/)
const offset=1e16
checkInvalid([[offset,0,0],[offset+10,0,0],[offset,6,0],[offset,0,2]],[cell],/precision/)
console.log('Sparse Tet4 refinement load, moment and mesh checks passed')
