'use strict'
const assert=require('node:assert/strict'),heat=require('../../src/studies/thermal-study')
const near=(a,b)=>assert(Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),a+' != '+b)
const {model,options}=heat.nonmatching(),seam=options.interfaces[0]
const steady=heat.run(model,options),face=steady.interfaces[0]
near(face.areaMM2,200)
near(face.heatW,5)
near(face.meanJumpK,50)
assert.equal(face.overlapCount,4)
for(const [group,value] of [['Left',95],['Right',45]])for(const i of model.groups[group].flat())near(steady.temperature[i],value)
const reverse=heat.run(model,{...options,interfaces:[{from:'Right',to:'Left',resistance:.002,nonmatching:true}]})
near(reverse.interfaces[0].heatW,-5)
steady.temperature.forEach((t,i)=>near(t,reverse.temperature[i]))
assert.throws(()=>heat.run(model,{...options,interfaces:[{...seam,nonmatching:false}]}),/counts/)
assert.throws(()=>heat.run(model,{...options,interfaces:[{...seam,nonmatching:'true'}]}),/boolean/)
assert.throws(()=>heat.run(model,{...options,boundaries:[{group:'Left',flux:1}]}),/exterior boundary/)
assert.throws(()=>heat.run(model,{...options,boundaries:[{group:'Right',temperature:20}]}),/exterior boundary/)
const uniform=temperature=>heat.run(model,{...options,boundaries:options.boundaries.map(b=>({...b,temperature}))})
const cold=uniform(-273.15)
assert(cold.temperature.every(t=>t>=-273.15&&t< -273.15+1e-10))
near(cold.interfaces[0].heatW,0)
assert.throws(()=>uniform(-273.150000000001),/Invalid boundary value/)
// Insulated slabs, each 2 J/K total. Use a nonuniform initial field to
// exercise independent trace interpolation and per-body energy accounting.
for(const capacity of ['consistent','lumped']){
 const initial=model.nodes.map(([,y,z],i)=>(i<12?100:20)+y*z/10)
 const frames=[],dt=.2
 const run=heat.run(model,{...options,initial,capacity,boundaries:[],cp:1000,steps:10,dt},null,(_,__,read)=>frames.push(read().temperature))
 function energy(T,side){
  return model.elements.filter(e=>(e.nodes[0]>=12)===!!side).reduce((sum,e)=>sum+e.nodes.reduce((a,i)=>a+T[i],0)/8,0)*2/(side+2)
 }
 let heatJ=0
 run.history.forEach((f,i)=>{
  heatJ+=dt*f.interfaceW[0]
  near(energy(frames[i+1],0),energy(initial,0)-heatJ)
  near(energy(frames[i+1],1),energy(initial,1)+heatJ)
 })
 assert(heatJ>0)
}
function reject(change,pattern){
 const m=structuredClone(model)
 change(m)
 assert.throws(()=>heat.checkInterfaces(m,options),pattern)
}
reject(m=>m.groups.Right.pop(),/coverage/)
reject(m=>m.groups.Left[0][0]='1',/invalid/)
reject(m=>m.groups.Left[0][0]=0,/exterior linear/)
reject(m=>m.nodes.slice(12).forEach(p=>p[0]+=.01),/gap/)
reject(m=>m.nodes.slice(12).forEach(p=>p[1]+=.01),/coverage/)
reject(m=>m.nodes[12][1]+=.2,/parallelograms/)
// Two pyramids split across opposite diagonals. All four triangular
// intersections contribute, even though both sides have the same node positions.
const square=[[0,0,0],[10,0,0],[10,10,0],[0,10,0]]
const mesh={nodes:[...square,[5,5,10],...square,[5,5,-10]],
 elements:[[0,1,2,4],[0,2,3,4],[5,8,6,9],[6,8,7,9]].map(nodes=>({type:'Tet4',nodes})),
 groups:{Left:[[0,1,2],[0,2,3]],Right:[[5,8,6],[6,8,7]]},props:{rho:1e-9}}
const t=heat.run(mesh,{k:10,cp:1000,steps:1,dt:.1,initial:mesh.nodes.map((_,i)=>i<5?120:20),interfaces:[seam]})
near(t.interfaces[0].areaMM2,100)
assert.equal(t.interfaces[0].overlapCount,4)
const loss=mesh.elements.slice(0,2).flatMap(e=>e.nodes).reduce((s,i)=>s+120-t.temperature[i],0)/24
near(loss,t.interfaces[0].heatW*.1)
mesh.nodes.push([6,0,0],[5,2,0],[4,1,2])
mesh.elements.push({type:'Tet4',nodes:[0,10,11,12]})
mesh.groups.Left.push([0,10,11])
assert.throws(()=>heat.checkInterfaces(mesh,{interfaces:[seam]}),/Overlapping/)
console.log('Nonmatching heat passed 2 vs 3 faces, 5 W, 50 K, reversed sides, transient slab energies, crossed diagonals and geometry guards.')
