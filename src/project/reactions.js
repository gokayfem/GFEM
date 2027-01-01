// Partition constrained nodal forces once. Never double-count shared supports.
;(()=>{
'use strict'
function reactions(m,r,origin=[0,0,0]){
 if(!Array.isArray(origin)||origin.length!==3||!origin.every(Number.isFinite))
  throw Error('Reaction origin requires three finite coordinates in mm.')
 const zero=()=>Array(6).fill(0)
 // The global plane mode is only a default for 2D continuum elements.
 const {types}=typeof module!=='undefined'?require('../mechanics/elements'):globalThis.ElementLibrary
 const first=m.elements[0]
 const axisym=types[first.type]?.dim===2&&(first.mode||m.mode)==='axisym'
 function add(sum,x,v,sign=1){
  if(axisym){sum[1]+=sign*v[1];return}
  for(let i=0;i<3;i++){
   const j=(i+1)%3,k=(i+2)%3
   sum[i]+=sign*v[i]
   sum[i+3]+=sign*((v[i+3]||0)+(x[j]-origin[j])*v[k]-(x[k]-origin[k])*v[j])
  }
 }
 const total=(rows,s=1)=>{
  const sum=zero()
  rows?.forEach((v,i)=>add(sum,m.nodes[i],v,s))
  return sum
 }
 const members=m.nodes.map(()=>new Set())
 ;(m.supports||[]).forEach((s,k)=>{
  const name=s.group?'Region '+s.group:'Node restraint '+(k+1)
  for(const i of s.nodes||m.groups[s.group].flat())members[i].add(name)
 })
 const zones=new Map()
 members.forEach((v,i)=>{
  if(!v.size&&!r.fixed[i].some(Boolean))return
  const key=v.size===1?[...v][0]:v.size?'Shared support nodes':'Other constrained nodes'
  if(!zones.has(key))zones.set(key,[])
  zones.get(key).push(i)
 })
 const abscissa=m.transient?'Time · s':m.steps?'Step':'Case'
 const frames=r.transient?.frames||r.steps?.frames||[r]
 if(frames.length*zones.size>200000)throw Error('Too many output regions across the selected history.')
 const curves=Object.create(null),reactionRegions=[]
 for(const [name,ids] of zones){
  const values=frames.map(frame=>{
   const sum=zero()
   for(const i of ids)add(sum,m.nodes[i],frame.R[i])
   return sum
  })
  reactionRegions.push({name,nodes:ids,values})
  if(curves&&Object.keys(curves).length<180)for(let i=0;i<6;i++)if(values.some(v=>Math.abs(v[i])>1e-12)){
   const label=axisym?'Axial · N':['Fx · N','Fy · N','Fz · N','Mx · N·mm','My · N·mm','Mz · N·mm'][i]
   curves[name+' / '+label]=values.map((v,j)=>[frames[j].time??(j+1),v[i]])
  }
 }
 const obstacle=zero()
 for(const cell of r.results)for(const c of cell.contact||[])add(obstacle,c.point,c.reaction)
 const ground=zero()
 m.elements.forEach((e,i)=>{
  if(e.type!=='Ground1')return
  // Reported axial force is internal. Its opposite acts on the structure.
  // Use the converged law, including any gap or damage history.
  const cell=r.results[i],axis=cell?.axes?.[0],force=cell?.resultants?.[0]?.force
  if(!Number.isFinite(force)||!Array.isArray(axis)||axis.length!==3||
     !(Math.abs(Math.hypot(...axis)-1)<1e-10))
   throw Error('Ground1 element '+(i+1)+' requires a final axial force and unit direction.')
  add(ground,m.nodes[e.nodes[0]],axis,-force)
 })
 const applied=total(r.f),support=total(r.R),inertial=total(r.inertiaAndDamping,-1)
 const sum=applied.map((v,i)=>v+support[i]+inertial[i]+obstacle[i]+ground[i])
 if(!sum.every(Number.isFinite))throw Error('Nonfinite final force or moment. Check origin and force scales.')
 const balance={applied,support,obstacle,ground,inertial,sum,origin,axisym,
  scope:'Final frame using reference lever arms. Shared support nodes count once. Ground includes Ground1 spring and interface forces. Damping stays with inertia. Equation forces can include internal transfers.'}
 return {reactionRegions,abscissa,curves,balance,historyX:frames.map((f,i)=>f.time??(i+1))}
}
if(typeof module!=='undefined')module.exports=reactions
else globalThis.GFEMReactions=reactions
})()

