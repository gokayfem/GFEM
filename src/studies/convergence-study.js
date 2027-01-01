// Uniform refinement with automatic stopping. Uses the same Elements solves as the editor.
;(()=>{
'use strict'
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const key=ids=>ids.slice().sort((a,b)=>a-b).join(',')
function check(ok,message){if(!ok)throw Error('Convergence · '+message)}
function example(){
 const model={name:'Triangular pulse',type:'Truss2',notes:'A guided bar, initially at rest, receives a 0.4 ms triangular pulse.',
  props:{area:10,E:1000,rho:3e-9},nodes:[[0,0,0],[100,0,0]],elements:[{type:'Truss2',nodes:[0,1]}],
  supports:[{nodes:[0],values:[0,0,0]},{nodes:[1],values:[null,0,0]}],
  groups:{},loads:[{kind:'nodal',nodes:[1],vector:[10,0,0]}],
  transient:{dt:.00005,factors:seq(41,i=>Math.max(0,1-Math.abs(i-4)/4))}}
 return {model,options:{kind:'time',tolerance:.005,maxLevels:7}}
}
function spatial(){
 const ring=z=>[[0,-10,z],[20,-10,z],[20,10,z],[0,10,z]]
 const model={name:'Brick bending',type:'Hex8',mode:'solid',notes:'Pure moment from a linear traction on the end face. Exact tip displacement is 0.1 mm.',
  nodes:[...ring(-10),...ring(10)],elements:[{type:'Hex8',nodes:seq(8,i=>i)}],props:{E:70000,nu:0},
  groups:{Root:[[0,4,7,3]],Tip:[[1,2,6,5]]},supports:[{group:'Root',values:[0,0,0]}],
  loads:[{kind:'traction',group:'Tip',vector:[1,0,0],linear:[0,0,0,-35]}]}
 return {model,options:{kind:'space',tolerance:.03,maxLevels:4}}
}
function subdivide(m,lib){
 const {bounds}=lib.topology(m)
 const nodes=m.nodes.slice(),shared=new Map(),elements=[]
 // Identity is topological. Never weld coincident nodes from disconnected parts.
 function center(ids){
  if(ids.length===1)return ids[0]
  const k=key(ids)
  if(!shared.has(k))shared.set(k,nodes.push(seq(3,j=>ids.reduce((s,i)=>s+m.nodes[i][j]/ids.length,0)))-1)
  return shared.get(k)
 }
 const corners=lib.types.Hex8.nodes
 for(const e of m.elements){
  const grid=new Map()
  for(const offset of corners){
   const child=corners.map(c=>{
    const xyz=c.map((v,i)=>(v+offset[i])/2)
    const id=xyz.join(',')
    if(!grid.has(id))grid.set(id,center(e.nodes.filter((_,i)=>xyz.every((v,j)=>!v||v===corners[i][j]))))
    return grid.get(id)
   })
   elements.push({...e,nodes:child})
  }
 }
 const groups=Object.fromEntries(Object.entries(m.groups||{}).map(([name,faces])=>[name,faces.flatMap(face=>{
  const v=bounds.get(key(face))?.inds
  check(v&&v.length===4,'Spatial groups require complete exterior quadrilateral faces.')
  return v.map((a,i)=>[a,center([a,v[(i+1)%4]]),center(v),center([a,v[(i+3)%4]])])
 })]))
 return {...m,nodes,elements,groups}
}
function halve(m){
 const p=m.transient,split=a=>seq(2*a.length-1,i=>i%2?.5*a[(i-1)/2]+.5*a[(i+1)/2]:a[i/2])
 const q={...p,dt:p.dt/2,factors:split(p.factors)}
 if(p.loadFactors)q.loadFactors=p.loadFactors.map(path=>path===null?null:split(path))
 if(p.supportFactors)q.supportFactors=split(p.supportFactors)
 return {...m,transient:q}
}
function monitor(frames,prior){
 let peak=0,delta=0
 const history=frames.map(({U},i)=>{
  const values=new Float64Array(U.length*3)
  for(let j=0;j<U.length;j++)for(let d=0;d<3;d++){
   const k=j*3+d,u=values[k]=U[j][d]
   peak=Math.max(peak,Math.abs(u))
   if(prior){
    const old=i%2?.5*(prior[(i-1)/2][k]+prior[(i+1)/2][k]):prior[i/2][k]
    delta=Math.max(delta,Math.abs(u-old))
   }
  }
  return values
 })
 return {history,peak,delta}
}
function run(model,options,rt){
 const lib=typeof module!=='undefined'?require('../mechanics/elements'):globalThis.ElementLibrary
 const {kind,tolerance,maxLevels}=options,time=kind==='time'
 check(Object.keys(options).every(k=>['kind','tolerance','maxLevels'].includes(k)),'Unknown option.')
 check(time||kind==='space','Choose time or space.')
 check(Number.isFinite(tolerance)&&tolerance>0&&tolerance<1,'Require 0 < tolerance < 1.')
 check(Number.isInteger(maxLevels)&&maxLevels>=3&&maxLevels<=12,'Use 3–12 levels including the starting solve.')
 if(time){
  check(model.transient,'A transient Elements case is required.')
  const support=model.transient.supportFactors
  check(!support||support.every(x=>x===support[0]),'Moving supports need consistent prescribed-motion interpolation.')
 }else{
  check(!model.transient&&!model.steps&&!model.modal&&!model.equations&&!model.obstacles&&!model.inertia&&
   model.elements.every(e=>e.type==='Hex8'),'Use a linear static Hex8 mesh.')
  check(model.supports?.every(s=>s.group&&s.values.every(v=>v===null||v===0)),'Use homogeneous face group supports.')
  check((model.loads||[]).every(l=>l.group&&['force','pressure','traction'].includes(l.kind)),'Use distributed face loads.')
  check(lib.topology(model).cells.every(c=>!c.pr.eigen&&!c.pr.bbar),'Use full integration without prestrain.')
 }
 let m=model,previous,priorDelta,history,reason='Maximum refinement levels reached.'
 const curves={},summary={converged:false,levels:0,tolerance}
 const result={summary,curves,abscissa:time?'Time intervals':'Elements'}
 for(let level=1;level<=maxLevels;level++){
  const solution=lib.solve(m,rt)
  const x=time?m.transient.factors.length-1:m.elements.length
  const point=(title,value)=>(curves[title]??=[]).push([x,value])
  let value,delta
  if(time){
   const a=monitor(solution.transient.frames,history)
   value=a.peak;delta=a.delta;history=a.history
   result.U=solution.U.map(row=>row.slice(0,3))
   Object.assign(summary,{peakDisplacement:value,dt:m.transient.dt,intervals:x})
   point('Peak translation · mm',value)
  }else{
   value=solution.energy
   delta=Math.abs(value-(previous??0))
   Object.assign(summary,{strainEnergy:value,elements:x,nodes:m.nodes.length})
   point('Strain energy · N mm',value)
  }
  check(Number.isFinite(value)&&Number.isFinite(delta),'Nonfinite refinement metric.')
  summary.levels=level
  if(level>1){
   const scale=Math.max(Math.abs(value),Math.abs(previous))
   const change=scale?delta/scale:0
   summary.relativeChange=change
   point('Successive change · %',100*change)
   if(level>=3){
    // Use Richardson only for a resolved decreasing sequence. A smaller
    // extrapolated error cannot waive the direct change criterion.
    const noise=1e-11*scale
    const quiet=delta<=noise&&priorDelta<=noise
    const order=delta>noise&&priorDelta>noise?Math.log2(priorDelta/delta):null
    const estimate=quiet?change:order>0?change/(2**order-1):null
    summary.observedOrder=order
    summary.estimatedError=estimate
    if(estimate!==null&&estimate<=tolerance&&change<=tolerance){
     summary.converged=true
     break
    }
   }
   priorDelta=delta
  }
  previous=value
  if(level===maxLevels)break
  if(time){
   const next=2*x+1
   if(next>10001||next*m.nodes.length>200000||next*m.elements.reduce((s,e)=>{
    const type=lib.types[e.type]
    return s+(e.nodes.length*(type.dofs?.length||type.dim))**2
   },0)>1e8||next*m.transient.loadFactors?.filter(Boolean).length>1e6){
    reason='Next time refinement exceeds the history budget.';break
   }
   m=halve(m)
  }else{
   if(8*x>4096){reason='Next spatial refinement exceeds 4096 bricks.';break}
   m=subdivide(m,lib)
   if(m.nodes.length>12000){reason='Next spatial refinement exceeds 12000 nodes.';break}
  }
 }
 if(!summary.converged)result.reason=reason
 return result
}
const api={example,spatial,run}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMConvergence=api
})()
