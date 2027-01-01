'use strict'
// Two 10 × 20 × 10 mm layers. Two Quad4 faces per side, no shared nodes.
// Permute facet node lists and reverse the patch order.
const assert=require('node:assert/strict')
const heat=require('../../src/studies/thermal-study'),lib=require('../../src/mechanics/elements')
const near=(x,y,tol=1e-8)=>assert(Number.isFinite(x)&&Math.abs(x-y)<tol*Math.max(1,Math.abs(y)),x+' != '+y)
function layers(){
 const nodes=[],elements=[],groups={Hot:[],Cold:[],Left:[],Right:[]}
 for(let side=0;side<2;side++){
  const index=(x,y,z)=>12*side+x+2*y+6*z
  for(let z=0;z<2;z++)for(let y=0;y<3;y++)for(let x=0;x<2;x++)nodes.push([(side+x)*10,10*y,10*z])
  for(let y=0;y<2;y++){
   const ids=lib.types.Hex8.nodes.map(([x,u,z])=>index((x+1)/2,y+(u+1)/2,(z+1)/2))
   elements.push({type:'Hex8',nodes:ids})
   groups[side?'Right':'Hot'].push([3,7,0,4].map(i=>ids[i]))
   groups[side?'Cold':'Left'].unshift([6,2,5,1].map(i=>ids[i]))
  }
 }
 return {nodes,elements,groups,props:{rho:1e-9}}
}
const model=layers(),original=structuredClone(model)
const seam={from:'Left',to:'Right',conductance:500}
const o={k:10,boundaries:[{group:'Hot',temperature:120},{group:'Cold',temperature:20}],interfaces:[seam]}
const a=heat.run(model,o)
assert.deepEqual(model,original)
const heatRate=100*2e-4/(.01/10+.002+.01/10)
near(a.interfaces[0].heatW,heatRate)
near(a.interfaces[0].meanJumpK,50)
near(a.interfaces[0].areaMM2,200)
for(const [name,t] of [['Hot',120],['Left',95],['Right',45],['Cold',20]]){
 for(const node of model.groups[name].flat())near(a.temperature[node],t)
}
const reversed=heat.run(model,{...o,interfaces:[{from:'Right',to:'Left',resistance:.002}]})
near(reversed.interfaces[0].heatW,-heatRate)
a.temperature.forEach((x,i)=>near(x,reversed.temperature[i]))
// A single anchor works across the finite conductance path.
heat.run(model,{...o,boundaries:o.boundaries.slice(0,1)}).temperature.forEach(x=>near(x,120))
assert.throws(()=>heat.run(model,{...o,interfaces:[],boundaries:o.boundaries.slice(0,1)}),/steady component/)
assert.throws(()=>heat.run(model,{...o,boundaries:[]}),/steady component/)
// Isolated system. Each slab has 2 J/K heat capacity. Integrate the
// backward Euler interface power and compare each slab's independent energy.
for(const capacity of ['consistent','lumped']){
 const dt=.5,initial=model.nodes.map((_,j)=>j<12?120:20)
 const history=[]
 const t=heat.run(model,{...o,cp:1000,steps:40,dt,capacity,initial,boundaries:[]},null,(_,__,read)=>history.push(read().temperature))
 let transmitted=0
 function energy(T,start){
  return T.slice(start,start+12).reduce((s,v,i)=>s+v*([2,3].includes(i%6)?2:1)/8,0)
 }
 t.history.forEach((frame,i)=>{
  transmitted+=dt*frame.interfaceW[0]
  const T=history[i+1]
  near(frame.storageW,0);near(frame.temperatureW,0);near(frame.surfaceW,0)
  near(energy(T,0),240-transmitted)
  near(energy(T,12),40+transmitted)
  near(frame.interfaceW[0],t.curves['Interface 1 · W'][i][1])
 })
 assert(transmitted>0&&transmitted<100)
}
for(const [list,msg] of [
 [[seam,seam],/reused/],
 [[{...seam,conductance:0}],/positive/],
 [[{...seam,resistance:.002}],/exactly one/],
 [[{from:'Left',to:'Right',resistance:'0.002'}],/positive/],
 [[{...seam,to:'Other'}],/nonempty/],
 [[{...seam,to:'Left'}],/reused/]
])assert.throws(()=>heat.run(model,{...o,interfaces:list}),msg)
assert.throws(()=>heat.run(model,{...o,boundaries:[{group:'Left',flux:1}]}),/exterior boundary/)
const mismatch=layers()
mismatch.groups.Right.pop()
assert.throws(()=>heat.run(mismatch,o),/counts/)
const gap=layers()
gap.nodes.slice(12).forEach(x=>x[0]+=.001)
assert.throws(()=>heat.run(gap,o),/exactly coincident/)
const nonplanar=layers()
nonplanar.nodes[12][0]+=.1
assert.throws(()=>heat.run(nonplanar,o),/planar/)
const same=layers()
assert.throws(()=>heat.run(same,{k:10,interfaces:[{...seam,to:'Hot'}]}),/disconnected/)
const order=layers()
assert.throws(()=>heat.run(order,{k:10,interfaces:[{...seam,to:'Cold'}]}),/face one another/)
const quadratic=require('../../src/models/element-examples')('Hex20')
assert.throws(()=>heat.run(quadratic,{k:10,interfaces:[{from:'Root',to:'Tip',conductance:500}]}),/linear triangle/)
// Oppositely oriented Tet4 traces. A 50 mm² triangle with lumped
// capacity transfers energy only through the paired trace nodes.
const tri=[[0,0,0],[10,0,0],[0,10,0]]
const tets={nodes:[...tri,[0,0,10],...tri,[0,0,-10]],
 elements:[{type:'Tet4',nodes:[0,1,2,3]},{type:'Tet4',nodes:[4,6,5,7]}],
 groups:{Left:[[0,2,1]],Right:[[5,4,6]]},props:{rho:1e-9}}
const t=heat.run(tets,{k:10,cp:1000,steps:1,dt:.1,initial:[120,120,120,120,20,20,20,20],interfaces:[seam]})
near(t.interfaces[0].areaMM2,50)
const loss=t.temperature.slice(0,4).reduce((s,x)=>s+120-x,0)/24
near(loss,t.interfaces[0].heatW*.1)
near(t.temperature.reduce((s,v)=>s+v,0),560)
console.log('Thermal interfaces passed 5 W slab transfer, 50 K jump, reciprocal resistance, insulated transient energies, anchor checks and invalid geometry.')
