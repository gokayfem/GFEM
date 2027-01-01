// Reversed displacement loading of small-strain J2 solids.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
function check(ok,message){if(!ok)throw Error('Cyclic solid: '+message)}
function example(){
 const nodes=[],elements=[],section=i=>[0,1,2,3].map(j=>4*i+j)
 for(let i=0;i<=4;i++){
  for(const z of [0,4])for(const y of [0,6])nodes.push([10*i,y,z])
  if(i)elements.push({type:'Hex8',nodes:[0,4,5,1,2,6,7,3].map(j=>4*(i-1)+j)})
 }
 const supports=[0,1,2].map(d=>({
  nodes:nodes.map((_,i)=>i).filter(i=>nodes[i][d]===0),
  values:[0,1,2].map(j=>j===d?0:null)
 }))
 return {model:{name:'Reversed loading of a steel coupon',nodes,elements,supports,loads:[],groups:{},
  props:{E:200000,nu:.3,plastic:{yield:250,H:2000,C:18000}}},
  options:{axis:0,nodes:section(4),turns:[.24,-.24,.24,0],increments:24}}
}
function run(m,o,rt,sample){
 const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
 const solve=node?require('../solver/nonlinear'):globalThis.solveNonlinear
 check(m?.nodes?.length<=1000&&m?.elements?.length<=512,'Use at most 1000 nodes and 512 elements.')
 check(m.elements.every(e=>['Tet4','Hex8'].includes(e?.type)),'Use Tet4 or Hex8 solids.')
 for(const k of ['steps','transient','modal','gravity','inertia','equations','contact','obstacles'])
  check(!(k in m),'Unsupported field '+k)
 check(!m.loads?.length,'Remove applied loads. The actuator supplies the force.')
 check((m.supports??[]).every(s=>!s.basis&&s.values?.every(x=>x===null||x===0)),'Use homogeneous Cartesian supports.')
 for(const key of Object.keys(o??{}))check(['axis','nodes','turns','increments'].includes(key),'Unknown option '+key)
 const {axis,nodes,turns,increments}=o??{}
 check([0,1,2].includes(axis),'Select an axis from 0 to 2.')
 check(Array.isArray(nodes)&&nodes.length&&new Set(nodes).size===nodes.length&&
  nodes.every(i=>Number.isInteger(i)&&i>=0&&i<m.nodes.length),'Choose unique actuator nodes.')
 check(Array.isArray(turns)&&turns.length>=2&&turns.length<=1000&&turns.every(Number.isFinite)&&
  turns.some(x=>x!==0),'Specify at least two displacement targets including a nonzero value.')
 const end=increments*turns.length
 check(Number.isInteger(increments)&&increments>0&&end<=1000,'Use positive integer increments with at most 1000 total steps.')
 const factors=[0]
 for(const b of turns){
  const a=factors.at(-1)
  for(let j=1;j<=increments;j++)factors.push(j===increments?b:a+(b-a)*j/increments)
 }
 const values=[null,null,null]
 values[axis]=1
 const ctx=lib.prepare({...m,supports:[...(m.supports??[]),{nodes,values}],steps:{factors}},rt)
 check(ctx.cells.every(c=>c.pr.plastic),'All cells require a J2 plastic material.')
 check(nodes.every(i=>ctx.index[i][axis]>=0),'Actuator nodes must belong to solid elements.')
 const forces=[],motion=[],stored=[],dissipated=[],residuals=[]
 let cuts=0
 const {steps:{frames}}=solve(ctx,({U,R,supportFactor,residual,cuts:count},outputs)=>{
  const j=forces.length
  const force=nodes.reduce((sum,i)=>sum+R[i][axis],0)
  const energy=outputs.reduce((sum,q)=>sum+q.energy,0)
  const loss=outputs.reduce((sum,q)=>sum+q.dissipation,0)
  check([force,energy,loss].every(Number.isFinite),'Nonfinite force or work.')
  forces.push([j,force]);motion.push([j,supportFactor]);stored.push([j,energy])
  dissipated.push([j,loss]);residuals.push([j,residual])
  cuts+=count
  sample?.(j,end,()=>({U}))
 })
 const loads=forces.map(p=>p[1])
 return {summary:{'Peak force · N':Math.max(...loads),'Minimum force · N':Math.min(...loads),
   'Final reaction · N':loads.at(-1),'Dissipated work · N·mm':dissipated.at(-1)[1],
   'Max free residual · N':Math.max(...residuals.map(p=>p[1])),'Cutbacks':cuts},
  curveAxes:{'Force loop · N':'Travel · mm'},
  curves:{'Force loop · N':forces.map(([j,f])=>[motion[j][1],f]),'Actuator force · N':forces,'Displacement · mm':motion,'Stored energy · N·mm':stored,
   'Dissipated work · N·mm':dissipated,'Free residual · N':residuals},
  abscissa:'Increment',U:frames.at(-1).U}
}
const api={example,run}
if(node)module.exports=api
else globalThis.GFEMCyclicSolid=api
})()
