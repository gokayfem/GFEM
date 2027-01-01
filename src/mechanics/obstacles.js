// Frictionless rigid obstacles, fixed normals and areas in the reference mesh.
;(()=>{
'use strict'
function check(ok,message){if(!ok)throw Error('Obstacle: '+message)}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const vector=a=>Array.isArray(a)&&a.length===3&&[a[0],a[1],a[2]].every(Number.isFinite)
const positive=x=>Number.isFinite(x)&&x>0
function geometry(o,hard){
 check(o&&typeof o==='object'&&!Array.isArray(o)&&['plane','pin'].includes(o.kind),'expected plane or pin.')
 const pin=o.kind==='pin',keys=['kind','group','origin','penalty',...(pin?['axis','radius','boreRadius']:['normal'])]
 for(const key of Object.keys(o))check(keys.includes(key),'unknown '+o.kind+' field '+key)
 check((hard&&o.penalty==null||positive(o.penalty))&&(!pin||positive(o.radius)),'expected positive penalty and pin radius.')
 if('boreRadius' in o)check(positive(o.boreRadius),'expected positive nominal boreRadius.')
 const v=pin?o.axis:o.normal
 check(vector(o.origin)&&vector(v),'expected finite XYZ origin and direction.')
 const length=Math.hypot(...v)
 check(positive(length),'zero or invalid direction.')
 const dir=v.map(x=>x/length)
 return point=>{
  const r=point.map((x,j)=>x-o.origin[j]),z=dot(r,dir)
  if(!pin)return {normal:dir,g0:z}
  const radial=r.map((x,j)=>x-z*dir[j]),rho=Math.hypot(...radial)
  check(positive(rho)&&rho>32*Number.EPSILON*Math.abs(z),'undefined normal at pin axis.')
  return {normal:radial.map(x=>x/rho),g0:rho-o.radius}
 }
}
function linearResponse(local,u,old){
 check(old==null||Array.isArray(old)&&!old.length,'expected empty contact history.')
 const n=u.length,k=local.k.slice(),force=new Float64Array(n)
 for(let i=0;i<n;i++){
  force[i]=-(local.b?.[i]??0)
  for(let j=0;j<n;j++)force[i]+=k[i*n+j]*u[j]
 }
 return {force,k,history:[],output:local.recover(u)}
}
function response(state,points,u){
 // Both solid laws return fresh trial arrays. Contact adds no history.
 const {force,k,output}=state,n=u.length
 let contactEnergy=0
 const contact=[]
 for(const {obstacle,group,face,point,normal,area,g0,penalty,B} of points){
  // g=g0+B.u. Active penalty potential is A*p*g^2/2.
  let gap=g0
  for(const [i,b] of B)gap+=b*u[i]
  const pressure=penalty*Math.max(0,-gap),load=pressure*area
  check(Number.isFinite(gap)&&Number.isFinite(load),'invalid gap or force.')
  if(gap<0){
   contactEnergy-=.5*load*gap
   for(const [i,b] of B){
    force[i]-=load*b
    for(const [j,c] of B)k[i*n+j]+=penalty*area*(b*c)
   }
  }
  contact.push({obstacle,group,face,point,normal,area,gap,pressure,reaction:normal.map(x=>x*load)})
 }
 return {...state,output:{...output,energy:output.energy+contactEnergy,contactEnergy,contact}}
}
function addObstacles(ctx,bounds,samples){
 const {m,X}=ctx,hard=m.contact?.method==='hard'
 if(!('obstacles' in m))return
 check(Array.isArray(m.obstacles)&&m.obstacles.length,'expected a nonempty array.')
 const byCell=new Map(),seen=new Set()
 // Area split by orientation for Model Check. Boundary faces wind outward,
 // so a normal that pushes into the body opposes the face normal.
 ctx.obstacleFacing=[]
 for(const [obstacle,o] of m.obstacles.entries()){
  const at=geometry(o,hard),{group,penalty}=o
  const facing={obstacle,group,kind:o.kind,inward:0,outward:0,tangent:0}
  ctx.obstacleFacing.push(facing)
  check(typeof group==='string'&&group.trim()&&Object.hasOwn(m.groups||{},group)&&m.groups[group].length,
   'expected a named nonempty face group.')
  for(const face of m.groups[group]){
   check(Array.isArray(face)&&face.every(Number.isInteger),'invalid face in '+group)
   const key=face.slice().sort((a,b)=>a-b).join(','),side=bounds.get(key)
   check(side&&!seen.has(key),'expected distinct complete exterior faces in '+group)
   seen.add(key)
   const {e,nc,inds}=side
   check(e.t.dim===3&&(!e.local.response||e.pr.plastic)&&!e.pr.hyperelastic,'requires a linear 3D solid or a small-strain J2 solid.')
   if(!byCell.has(e))byCell.set(e,[])
   const nodes=inds.map(i=>e.ns.indexOf(i)),base=X[inds[0]]
   if(o.boreRadius)inds.forEach(i=>check(Math.abs(at(X[i]).g0+o.radius-o.boreRadius)<=1e-6*o.boreRadius,
    'node '+(i+1)+' does not lie on the specified coaxial bore.'))
   for(const [w,N] of samples(nc,inds.length)){
    const interpolate=k=>base.map((x,j)=>inds.reduce((s,id,i)=>s+N[i][k]*(X[id][j]-x),0))
    const point=interpolate(0).map((x,j)=>x+base[j])
    const outward=cross(interpolate(1),interpolate(2)),size=Math.hypot(...outward),area=w*size
    check(positive(area)&&vector(point),'degenerate contact face.')
    const {normal,g0:meshGap}=at(point),B=[]
    const cosine=dot(outward,normal)/size
    facing[cosine<-.1?'inward':cosine>.1?'outward':'tangent']+=area
    // Only the initial clearance changes. Normals, area weights, lever
    // arms and virtual displacements still come from the reference mesh.
    const g0=o.boreRadius?o.boreRadius-o.radius:meshGap
    nodes.forEach((node,i)=>normal.forEach((v,d)=>{
     if(v)B.push([3*node+d,N[i][0]*v])
    }))
    const q={obstacle,group,face:inds,point,area,normal,g0,penalty,B}
    if(hard&&m.contact.friction){
     const a=cross(normal,Math.abs(normal[2])<.9?[0,0,1]:[0,1,0])
     const t=a.map(x=>x/Math.hypot(...a))
     q.axes=[t,cross(normal,t)]
     q.tangents=q.axes.map(dir=>inds.flatMap((node,i)=>
      dir.map((v,d)=>[ctx.index[node][d],N[i][0]*v])).filter(([,v])=>v!==0))
    }
    byCell.get(e).push(q)
   }
  }
 }
 if(hard){
  ctx.contacts=[]
  for(const [cell,points] of byCell)for(const q of points)
   ctx.contacts.push({...q,id:cell.id,B:q.B.map(([i,a])=>[cell.h[i],a])})
  return
 }
 for(const [{local},points] of byCell){
  const solid=local.response||((u,old)=>linearResponse(local,u,old))
  local.response=(u,old)=>response(solid(u,old),points,u)
  // Force scale of the initial gap, whose roundoff enters the contact force.
  local.gapScale=points.reduce((s,q)=>s+q.penalty*q.area*Math.abs(q.g0),0)
 }
}
if(typeof module!=='undefined')module.exports=addObstacles
else globalThis.addObstacles=addObstacles
})()

