'use strict'
const assert=require('node:assert/strict')
const {solve}=require('../../src/mechanics/elements')

// A constrained 100 MN reaction in X must not hide a 3 mN load in Y.
// In compression the parallel gap closes, giving k = 1 + 2 N/mm.
const model={
 nodes:[[0,0,0]],
 elements:[{k:1e8,dir:[1,0,0]},{k:1,dir:[0,1,0]},
  {k:2,dir:[0,1,0],interface:{kind:'gap',clearance:0}}]
  .map(props=>({type:'Ground1',nodes:[0],props})),
 supports:[{nodes:[0],values:[1,null,0]}],
 loads:[{kind:'nodal',nodes:[0],vector:[0,-.003]}],
 steps:{factors:[1,-1,0],supportFactors:[1,1,1]}
}
for(const solver of ['band','sparse']){
 const {frames}=solve({...model,solver}).steps
 for(const [i,u] of [-.001,.003,0].entries()){
  assert(Math.abs(frames[i].U[0][1]-u)<1e-14,solver+' lost the Y displacement')
  assert(frames[i].residual<1e-14)
 }
}
// Projected y=z has two unit springs plus the gap under compression.
const tied={...model,elements:[...model.elements,{type:'Ground1',nodes:[0],props:{dir:[0,0,1],k:1}}],
 supports:[{nodes:[0],values:[1,null,null]}],
 equations:[{kind:'linear',terms:[[0,1,1],[0,2,-1]],value:0}]}
const frames=solve(tied).steps.frames
for(const [i,u] of [-.00075,.0015,0].entries()){
 assert(Math.abs(frames[i].U[0][2]-u)<1e-14)
 assert(frames[i].residual<1e-14)
}
const G=(node,props)=>({type:'Ground1',nodes:[node],props})
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],gap={kind:'gap',clearance:0}
const close=(x,y,label)=>assert(Math.abs(x-y)<=1e-7*Math.abs(y)+1e-15,label+': '+x+' != '+y)
// No applied load. A prescribed base motion drives a soft gap through a
// unit spring while the same base node carries a large X reaction.
// In compression u = d/4, in tension u = d/2.
const driven=(k,d)=>({nodes:[[0,0,0],[0,1,0]],
 elements:[G(0,{k,dir:X}),{type:'Spring2',nodes:[0,1],props:{k:1}},G(1,{k:1,dir:Y}),G(1,{k:2,dir:Y,interface:gap})],
 supports:[{nodes:[0],values:[1,-d,0]},{nodes:[1],values:[0,null,0]}],loads:[],steps:{factors:[1,-1,0,.5]}})
for(const k of [1e-3,1,1e4,1e8,1e9])for(const solver of ['band','sparse']){
 const d=.003,run=solve({...driven(k,d),solver}).steps.frames
 for(const [i,u] of [-d/4,d/2,0,-d/8].entries())close(run[i].U[1][1],u,'driven '+k+' '+solver)
}
// The same drive through an affine equation.
const coupled=driven(1e8,.003)
coupled.elements.push(G(1,{k:1,dir:Z}))
coupled.supports[1].values=[0,null,null]
coupled.equations=[{kind:'linear',terms:[[1,1,1],[1,2,-1]],value:0}]
close(solve(coupled).steps.frames[0].U[1][2],-.003/5,'driven tie')
// A rotated drive mixes X and Y on the soft node.
const c=Math.SQRT1_2,axis=[c,c,0]
const rotated={nodes:[[0,0,0],[c,c,0]],
 elements:[G(0,{k:1e8,dir:Z}),{type:'Spring2',nodes:[0,1],props:{k:1}},G(1,{k:1,dir:axis}),G(1,{k:2,dir:axis,interface:gap})],
 supports:[{nodes:[0],values:[-.004*c,-.004*c,1]},{nodes:[1],values:[null,0,0],basis:[[c,c,0],[-c,c,0],Z]}],
 loads:[],steps:{factors:[1]}}
close(solve(rotated).steps.frames[0].U[1][0],-.001*c,'rotated drive')

// Transient trials. A stiff, heavily loaded neighbor must not hide the
// response of a soft oscillator.
const history={dt:.1,factors:Array(11).fill(1)}
const soft={nodes:[[0,0,0]],elements:[G(0,{k:1,dir:Y}),G(0,{k:2,dir:Y,interface:gap})],
 supports:[{nodes:[0],values:[0,null,0]}],inertia:[{node:0,mass:1}],
 loads:[{kind:'nodal',nodes:[0],vector:[0,-.003]}],transient:history}
const alone=solve(soft).transient.frames
const shared={...soft,elements:[...soft.elements,G(0,{k:1e8,dir:Z})],supports:[{nodes:[0],values:[0,null,null]}],
 loads:[...soft.loads,{kind:'nodal',nodes:[0],vector:[0,0,1e8]}]}
const apart={...soft,nodes:[[0,0,0],[1,0,0]],elements:[...soft.elements,G(1,{k:1e9,dir:Z})],
 supports:[...soft.supports,{nodes:[1],values:[0,0,null]}],inertia:[...soft.inertia,{node:1,mass:1}],
 loads:[...soft.loads,{kind:'nodal',nodes:[1],vector:[0,0,1e9]}],
 transient:{...history,displacement:[[0,0,0,0,0,0],[0,0,1,0,0,0]]}}
const linked={...apart,equations:[{kind:'linear',terms:[[0,1,1],[0,0,-1]],value:0}],
 elements:[...apart.elements,G(0,{k:1,dir:X})],supports:[{nodes:[0],values:[null,null,0]},apart.supports[1]]}
for(const [label,m] of [['shared',shared],['apart',apart]])
 solve(m).transient.frames.forEach((f,i)=>close(f.U[0][1],alone[i].U[0][1],label+' frame '+i))
const pair={...linked,nodes:soft.nodes,elements:[...soft.elements,linked.elements[3]],supports:linked.supports.slice(0,1),
 inertia:soft.inertia,loads:soft.loads,transient:history}
const reference=solve(pair).transient.frames
solve(linked).transient.frames.forEach((f,i)=>close(f.U[0][1],reference[i].U[0][1],'linked frame '+i))

// Well-scaled solids under support drive, release and reversal still converge.
const example=require('../../src/models/element-examples')
for(const props of [{E:70000,nu:.3,plastic:{yield:100,H:1000}},{E:3,nu:.45,hyperelastic:true}]){
 const m=example('Hex8')
 m.props=props;m.loads=[]
 m.supports.push({group:'Tip',values:[null,null,3]})
 m.steps={factors:[.5,1,.01,0,-.5]}
 const r=solve(m)
 close(r.U[m.groups.Tip[0][0]][2],-1.5,'solid drive')
 assert(r.steps.frames.every(f=>f.cuts===0))
}
console.log('Independent loaded, support-driven and transient equations balance despite a large orthogonal reaction.')
