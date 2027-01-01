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
// One channel per free node component. Connected parts share a scale floor.
function channels(m,lib){
 const {X,cells}=lib.topology(m),parent=X.map((_,i)=>i),mask=new Uint8Array(X.length)
 const root=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
 const join=ids=>{for(const i of ids)parent[root(i)]=root(ids[0])}
 for(const {ns,dofs} of cells){
  join(ns)
  for(const i of ns)for(const d of dofs)mask[i]|=1<<d
 }
 for(const e of m.equations||[])join(e.kind==='linear'?e.terms.map(t=>t[0]):[e.master,e.slave])
 const held=new Uint8Array(X.length)
 for(const s of m.supports||[])if(!s.basis)for(const i of s.nodes??m.groups[s.group].flat())
  s.values.forEach((v,d)=>{if(v!==null)held[i]|=1<<d})
 const parts=new Map(),list=[]
 X.forEach((x,i)=>{
  const r=root(i)
  if(!parts.has(r))parts.set(r,{id:parts.size,lo:x.slice(),hi:x.slice()})
  const part=parts.get(r)
  for(let d=0;d<3;d++){part.lo[d]=Math.min(part.lo[d],x[d]);part.hi[d]=Math.max(part.hi[d],x[d])}
  for(let d=0;d<6;d++)if(mask[i]&~held[i]&(1<<d))list.push({node:i,d,part:part.id})
 })
 const size=[...parts.values()].map(({lo,hi})=>Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])||1)
 return {list,size,rotates:list.some(c=>c.d>2)}
}
function monitor(frames,prior,{list}){
 const peak=new Float64Array(list.length),delta=new Float64Array(list.length)
 let translation=0,rotation=0,moves=false
 const history=frames.map(({U},i)=>{
  const values=new Float64Array(list.length)
  for(const row of U)for(let d=0;d<row.length;d++){
   if(d<3)translation=Math.max(translation,Math.abs(row[d]));else rotation=Math.max(rotation,Math.abs(row[d]))
  }
  for(let k=0;k<list.length;k++){
   const {node,d}=list[k],u=values[k]=U[node][d]??0
   peak[k]=Math.max(peak[k],Math.abs(u))
   if(i&&u!==(frames[0].U[node][d]??0))moves=true
   if(prior){
    const old=i%2?.5*(prior[(i-1)/2][k]+prior[(i+1)/2][k]):prior[i/2][k]
    delta[k]=Math.max(delta[k],Math.abs(u-old))
   }
  }
  return values
 })
 return {history,peak,delta,translation,rotation,moves}
}
// Per-component scale. Floors keep negligible components of one part from
// dominating, and the part size links translations with rotations.
function scales(now,before,{list,size}){
 const own=now.map((v,k)=>Math.max(v,before[k])),top=size.map(()=>[0,0,0,0,0,0]),all=[0,0]
 list.forEach(({d,part},k)=>{
  top[part][d]=Math.max(top[part][d],own[k])
  all[d<3?0:1]=Math.max(all[d<3?0:1],own[k])
 })
 const floor=top.map((t,p)=>{
  const u=Math.max(t[0],t[1],t[2]),r=Math.max(t[3],t[4],t[5]),L=size[p]
  return t.map((v,d)=>Math.max(.5*v,d<3?Math.max(.25*u,.05*r*L,1e-9*all[0]):Math.max(.25*r,.05*u/L,1e-9*all[1])))
 })
 return own.map((v,k)=>Math.max(v,floor[list[k].part][list[k].d]))
}
function assess(delta,priorDelta,scale,tolerance){
 const change=scale?delta/scale:0
 // Use Richardson only for a resolved decreasing sequence. A smaller
 // extrapolated error cannot waive the direct change criterion.
 const noise=1e-11*scale
 const quiet=delta<=noise&&priorDelta<=noise
 const order=delta>noise&&priorDelta>noise?Math.log2(priorDelta/delta):null
 const estimate=quiet?change:order>0?change/(2**order-1):null
 return {change,order,estimate,pass:estimate!==null&&estimate<=tolerance&&change<=tolerance}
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
 let m=model,previous,priorDelta,history,watched,reason='Maximum refinement levels reached.'
 const curves={},summary={converged:false,levels:0,tolerance}
 const result={summary,curves,abscissa:time?'Time intervals':'Elements'}
 for(let level=1;level<=maxLevels;level++){
  const solution=lib.solve(m,rt)
  const x=time?m.transient.factors.length-1:m.elements.length
  const point=(title,value)=>(curves[title]??=[]).push([x,value])
  let value,delta
  if(time){
   watched??=channels(model,lib)
   const a=monitor(solution.transient.frames,history,watched)
   value=a.peak;delta=a.delta;history=a.history
   result.U=solution.U.map(row=>row.slice(0,3))
   Object.assign(summary,{peakDisplacement:a.translation,...(watched.rotates?{'Peak rotation · rad':a.rotation}:{}),
    dt:m.transient.dt,intervals:x})
   point('Peak translation · mm',a.translation)
   if(watched.rotates)point('Peak rotation · rad',a.rotation)
   if(!a.moves){
    check(value.every(Number.isFinite),'Nonfinite refinement metric.')
    summary.levels=level
    reason='No monitored translation or rotation responds. Check loads and initial conditions.'
    break
   }
  }else{
   value=[solution.energy]
   delta=[Math.abs(solution.energy-(previous?.[0]??0))]
   Object.assign(summary,{strainEnergy:solution.energy,elements:x,nodes:m.nodes.length})
   point('Strain energy · N mm',solution.energy)
  }
  check(value.every(Number.isFinite)&&delta.every(Number.isFinite),'Nonfinite refinement metric.')
  summary.levels=level
  if(level>1){
   const scale=time?scales(value,previous,watched):[Math.max(Math.abs(value[0]),Math.abs(previous[0]))]
   // Judge each direction of each connected part by its largest scaled change.
   // Every group must pass. Report the worst failing one, else the largest change.
   const groups=new Map()
   let change=0
   for(let k=0;k<delta.length;k++){
    const id=time?6*watched.list[k].part+watched.list[k].d:0
    let g=groups.get(id)
    if(!g)groups.set(id,g={now:0,before:0,at:k})
    const now=scale[k]?delta[k]/scale[k]:0
    if(now>g.now){g.now=now;g.at=k}
    if(priorDelta&&scale[k])g.before=Math.max(g.before,priorDelta[k]/scale[k])
    change=Math.max(change,now)
   }
   let worst,at=0
   for(const g of groups.values()){
    // Roundoff in a secondary group needs no resolved order.
    if(level>=3&&g.now<change&&Math.max(g.now,g.before)<=1e-3*tolerance)continue
    const r=level>=3?assess(g.now,g.before,1,tolerance):{change:g.now,pass:true}
    if(!worst||(worst.pass&&!r.pass)||(worst.pass===r.pass&&r.change>worst.change)){worst=r;at=g.at}
   }
   summary.relativeChange=change
   point('Successive change · %',100*change)
   if(time&&level>=3){
    const {node,d}=watched.list[at]
    summary['Governing component']='Node index '+node+' · '+['X','Y','Z','RX','RY','RZ'][d]
   }
   if(level>=3){
    summary.observedOrder=worst.order
    summary.estimatedError=worst.estimate
    if(worst.pass){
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
