'use strict'
const assert=require('node:assert/strict')
const {checkPair,remesh}=require('../../src/project/regions')
const {topology}=require('../../src/mechanics/elements')
const coarse=structuredClone(require('../../examples/lug.json'))
const fine=require('../../examples/lug-fine.json')
coarse.loads[0].value=39
coarse.supports[0].values[2]=.01
coarse.materials.Steel.E=195000
const refined=remesh(coarse,fine,topology)
assert.deepEqual(refined.elements,fine.elements)
assert.deepEqual(refined.groups,fine.groups)
assert.deepEqual(refined.nodes,fine.nodes)
for(const k of ['supports','loads','materials']){
 assert.deepEqual(refined[k],coarse[k])
 assert.notStrictEqual(refined[k],coarse[k])
}
assert.equal(fine.loads[0].value,50)
assert.deepEqual(remesh(refined,require('../../examples/lug.json'),topology),coarse)

function reject(change,pattern){
 const m=structuredClone(fine)
 change(m)
 assert.throws(()=>remesh(coarse,m,topology),pattern)
}
function swap(a,i,j){[a[i],a[j]]=[a[j],a[i]]}
reject(m=>swap(m.groups,'Upper bore','Lower bore'),/Geometry mismatch/)
reject(m=>swap(m.groups['Upper bore'][0],3,4),/trace order/)
// The first fine Tet10 has an interior face. Permute all its midsides
// while leaving the corner connectivity and the total node set intact.
reject(m=>{
 const ns=m.elements[0].nodes
 ns.push(ns.splice(4,1)[0])
},/higher-order/)
reject(m=>m.groups['Upper bore'][0].splice(3),/complete exterior/)
reject(m=>m.groups.other=m.groups['Upper bore'],/overlapping/)
reject(m=>m.groups['Base underside'].pop(),/Geometry mismatch/)
reject(m=>m.supports=[{nodes:[0],values:[0]}],/named boundary/)
reject(m=>m.loads=[{kind:'nodal',group:'Upper bore',vector:[1]}],/nodal/)
reject(m=>m.transient={},/histories/)
reject(m=>m.equations=[{}],/equations/)
reject(m=>m.elements[0].props={E:12},/overrides/)

const tet=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]]
const twins={
 nodes:[...tet,...tet],
 elements:[{type:'Tet4',nodes:[0,1,2,3],material:'A'},{type:'Tet4',nodes:[4,5,6,7],material:'B'}],
 materials:{A:{E:10},B:{E:20}},groups:{left:[[0,2,1]],right:[[4,6,5]]}
}
assert.throws(()=>remesh(twins,twins,topology),/Ambiguous boundary/)
twins.nodes=[...tet,...tet.map(([x,y,z])=>[x+2,y,z])]
const swapped=structuredClone(twins)
swapped.elements[0].material='B'
swapped.elements[1].material='A'
assert.throws(()=>remesh(twins,swapped,topology),/Geometry mismatch for material/)

// Rotated and reversed quadratic faces. Same node set on the wrong edges
// must fail, as must a face center exchanged with an edge midpoint.
function pair(nc,a,b){checkPair({nc,inds:a},{nc,inds:b})}
pair(2,[0,1,2],[1,0,2])
assert.throws(()=>pair(2,[0,1],[0,1]),/orientation/)
pair(3,[0,1,2,3,4,5],[1,0,2,3,5,4])
assert.throws(()=>pair(3,[0,1,2,3,4,5],[1,0,2,5,3,4]),/higher-order/)
const q=[0,1,2,3,4,5,6,7,8]
pair(4,q,[2,1,0,3,5,4,7,6,8])
assert.throws(()=>pair(4,q,[2,1,0,3,5,4,8,6,7]),/higher-order/)
assert.throws(()=>pair(4,q,[2,1,0,3,5,4,7,6]),/higher-order/)
assert.throws(()=>pair(4,q.slice(0,4),[0,2,1,3]),/orientation/)
console.log('Named lug remesh round trip, invalid selections and oriented higher-order traces passed')

// Rotate about Y, optionally reflecting across the XZ plane. The pressure
// gradient and prescribed local displacement axes transform with the part.
function transformed(source,mirror){
 const m=structuredClone(source)
 const vector=([x,y,z])=>[.8*x+.6*z,mirror?-y:y,-.6*x+.8*z]
 m.nodes=m.nodes.map(vector)
 m.supports[0].basis=[[1,0,0],[0,1,0],[0,0,1]].map(vector)
 const [offset,...gradient]=m.loads[0].linear
 m.loads[0].linear=[offset,...vector(gradient)]
 if(mirror){
  // Swap vertices 0 and 1 and follow the Gmsh edges to restore handedness.
  for(const e of m.elements){
   assert.equal(e.type,'Tet10')
   e.nodes=[1,0,2,3,4,6,5,9,8,7].map(j=>e.nodes[j])
  }
  for(const group of Object.values(m.groups))for(const face of group){
   swap(face,0,1);swap(face,4,5)
  }
 }
 return {m,vector}
}
const {solve}=require('../../src/mechanics/elements')
const originals=[coarse,refined].map(m=>solve(m))
function close(x,y){
 assert(Math.abs(x-y)<=1e-7*Math.max(1,Math.abs(y)),x+' differs from '+y)
}
for(const mirror of [false,true]){
 const {m:a,vector}=transformed(coarse,mirror)
 const {m:b}=transformed(fine,mirror)
 assert.throws(()=>remesh(coarse,b,topology),/Geometry mismatch/)
 assert.throws(()=>remesh(a,fine,topology),/Geometry mismatch/)
 const forward=remesh(a,b,topology),back=remesh(forward,a,topology)
 for(const [k,m] of [back,forward].entries()){
  const ref=originals[k],r=solve(m)
  close(r.energy,ref.energy)
  for(const field of ['R','U','f'])ref[field].forEach((row,i)=>
   vector(row).forEach((x,d)=>close(r[field][i][d],x)))
  // Reflection permutes integration stations within each tetrahedron.
  const vm=e=>e.samples.map(s=>s[6]).sort((x,y)=>x-y)
  ref.results.forEach((e,i)=>{
   const actual=vm(r.results[i])
   vm(e).forEach((v,j)=>close(actual[j],v))
  })
 }
}
console.log('Rotated and mirrored lug transfers preserve stress, energy, loads, reactions and displacements')
