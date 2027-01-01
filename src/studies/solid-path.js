// Quasistatic finite-strain solids with a common downward actuator displacement.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
function check(ok,message){if(!ok)throw Error('Solid path: '+message)}
function example(){
 const nodes=[],elements=[],face=i=>[0,1,2,3].map(j=>4*i+j)
 for(let i=0;i<=16;i++){
  const x=5*i-40,y=10-Math.abs(x)/4
  for(const z of [-3,3])for(const dy of [-1,1])nodes.push([x,y+dy,z])
  if(i)elements.push({type:'Hex8',nodes:[0,4,5,1,2,6,7,3].map(j=>4*(i-1)+j)})
 }
 return {model:{name:'Solid arch with a guided crown',nodes,elements,props:{E:1000,nu:.3,hyperelastic:true},
  supports:[{nodes:[...face(0),...face(16)],values:[0,0,0]},{nodes:face(8),values:[0,null,0]}],
  loads:[],groups:{}},options:{nodes:face(8),travel:15,steps:60}}
}
function run(m,o,rt,sample){
 const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
 const solve=node?require('../solver/nonlinear'):globalThis.solveNonlinear
 check(m?.nodes?.length<=1000&&m?.elements?.length<=512,'Use at most 1000 nodes and 512 elements.')
 check(m.elements.every(e=>['Tet4','Hex8'].includes(e?.type)),'Use Tet4 or Hex8 solids.')
 check(!('mode' in m)||m.mode==='solid','Use solid mode.')
 for(const key of ['steps','modal','transient','gravity','inertia','equations','contact','obstacles'])
  check(!(key in m),'Unsupported field '+key)
 check(!m.loads?.length,'Remove applied loads. The actuator supplies the force.')
 check((m.supports??[]).every(s=>!s.basis&&s.values?.every(x=>x===null||x===0)),'Use homogeneous Cartesian supports.')
 for(const key of Object.keys(o??{}))check(['nodes','steps','travel'].includes(key),'Unknown option '+key)
 const {nodes,steps,travel}=o??{}
 check(Array.isArray(nodes)&&nodes.length&&new Set(nodes).size===nodes.length&&
  nodes.every(i=>Number.isInteger(i)&&i>=0&&i<m.nodes.length),'Choose unique control nodes.')
 check(Number.isInteger(steps)&&steps>=2&&steps<=1000,'Use 2–1000 increments.')
 check(Number.isFinite(travel)&&travel>0,'Travel must be positive.')
 const factors=Array.from({length:steps+1},(_,i)=>i/steps)
 const ctx=lib.prepare({...m,supports:[...(m.supports??[]),{nodes,values:[null,-travel,null]}],steps:{factors}},rt)
 const {cells,n,index,build,apply}=ctx
 check(cells.every(c=>c.pr.hyperelastic===true),'All cells require neo-Hookean elasticity (hyperelastic: true).')
 const driven=nodes.map(i=>index[i][1])
 check(driven.every(i=>i>=0),'Control nodes must belong to solid elements.')
 const {steps:{frames}}=solve(ctx)
 const zero=new Float64Array(n),unit=new Float64Array(n)
 for(const i of driven)unit[i]=-1
 const forces=[],slopes=[],energies=[],limits=[]
 let maxResidual=0,cuts=0
 for(const {U,R,supportFactor,residual,cuts:count} of frames){
  const x=supportFactor*travel
  const force=nodes.reduce((sum,i)=>sum-R[i][1],0)
  const u=new Float64Array(n)
  index.forEach((row,i)=>{for(let j=0;j<3;j++)if(row[j]>=0)u[row[j]]=U[i][j]})
  let energy=0
  const mats=cells.map(({h,local})=>{
   const state=local.response(Float64Array.from(h,i=>u[i]),null)
   energy+=state.output.energy
   return state.k
  })
  // Differentiate equilibrium with respect to travel. Free DOFs relax
  // under a unit stroke. Only the actuator reactions do incremental work.
  const dr=apply(mats,build(mats).solve(zero,unit))
  const slope=driven.reduce((sum,i)=>sum-dr[i],0)
  check([force,slope,energy].every(Number.isFinite),'Nonfinite path result.')
  if(slopes.length){
   const [a,k]=slopes.at(-1)
   if(k<0&&slope>=0||k>0&&slope<=0){
    const scale=Math.max(Math.abs(k),Math.abs(slope))
    limits.push(a+(x-a)*((k/scale)/(k/scale-slope/scale)))
   }
  }
  forces.push([x,force]);slopes.push([x,slope]);energies.push([x,energy])
  maxResidual=Math.max(maxResidual,residual)
  cuts+=count
  sample?.(x,travel,()=>({U}))
 }
 const peak=forces.reduce((p,q)=>q[1]>p[1]?q:p)
 return {summary:{'Peak sampled force · N':peak[1],'Motion at peak · mm':peak[0],
  'Minimum tangent · N/mm':Math.min(...slopes.map(p=>p[1])),
  ...Object.fromEntries(limits.map((x,i)=>['Tangent zero '+(i+1)+' · mm',x])),
  'Max free residual · N':maxResidual,'Cutbacks':cuts},
  curves:{'Downward force · N':forces,'Tangent · N/mm':slopes,'Strain energy · N·mm':energies},
  abscissa:'Downward motion · mm',U:frames.at(-1).U}
}
const api={run,example}
if(node)module.exports=api
else globalThis.GFEMSolidPath=api
})()
