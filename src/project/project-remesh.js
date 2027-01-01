// Stage a replacement off the live project. No field interpolation.
;(()=>{
'use strict'
const get=(file,name)=>typeof module!=='undefined'?require(file):globalThis[name]
const check=(ok,msg)=>{if(!ok)throw Error('Remesh: '+msg)}
const key=q=>q.slice().sort((a,b)=>a-b).join(',')
const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2]
const diff=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]]
const xyz=[0,1,2]
function segment(a,b,p){
 const u=diff(b,a),v=diff(p,a),s=Math.min(1,Math.max(0,dot(u,v)/dot(u,u)))
 const x=v[0]-s*u[0],y=v[1]-s*u[1],z=v[2]-s*u[2]
 return x*x+y*y+z*z
}
function distance2([a,b,c],p){
 const u=diff(b,a),v=diff(c,a),w=diff(p,a)
 const uu=dot(u,u),vv=dot(v,v),uv=dot(u,v),wu=dot(w,u),wv=dot(w,v)
 const det=uu*vv-uv*uv
 check(det>0&&Number.isFinite(det),'Degenerate sampled triangle.')
 const t=(wu*vv-wv*uv)/det,s=(wv*uu-wu*uv)/det
 if(s<0||t<0||s+t>1)return Math.min(segment(a,b,p),segment(b,c,p),segment(c,a,p))
 const x=w[0]-t*u[0]-s*v[0],y=w[1]-t*u[1]-s*v[1],z=w[2]-t*u[2]-s*v[2]
 return x*x+y*y+z*z
}
// Nearest triangle search with branch pruning. Reuse a tree per patch.
function tree(tris){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 for(const q of tris)for(const p of q)for(const k of xyz){
  lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])
 }
 const size=diff(hi,lo),axis=size.indexOf(Math.max(...size))
 if(tris.length<=10)return {lo,hi,tris}
 const mid=tris.length>>1
 const center=q=>q[0][axis]+q[1][axis]+q[2][axis]
 tris.sort((a,b)=>center(a)-center(b))
 return {lo,hi,left:tree(tris.slice(0,mid)),right:tree(tris.slice(mid)),axis,
  split:center(tris[mid])/3}
}
function nearest(node,p,best,budget){
 let d=0
 for(const k of xyz)d+=Math.max(0,node.lo[k]-p[k],p[k]-node.hi[k])**2
 if(d>=best)return best
 if(node.tris){
  budget.tests+=node.tris.length
  check(budget.tests<=2e7,'Local comparison budget exceeded. Simplify the mesh.')
  for(const q of node.tris)best=Math.min(best,distance2(q,p))
  return best
 }
 const first=p[node.axis]<node.split
 best=nearest(first?node.left:node.right,p,best,budget)
 return nearest(first?node.right:node.left,p,best,budget)
}
function patches(top,m){
 const byFace=new Map(),sets=new Map(),pending=new Map()
 for(const [name,group] of Object.entries(m.groups))for(const q of group)byFace.set(key(q),name)
 function add(id,s){
  const k=JSON.stringify(id)
  if(!sets.has(k))sets.set(k,[])
  sets.get(k).push(s)
 }
 // Match the exterior by both body and region. Interior body pairs must
 // retain a shared interface, not merely coincident duplicate nodes.
 for(const [id,s] of top.bounds)add([s.e.e.material,byFace.get(id)??null],s)
 for(const c of top.cells)c.t.faceNodes.forEach((q,j)=>{
  const inds=q.map(i=>c.ns[i]),id=key(inds)
  if(top.bounds.has(id))return
  if(!pending.has(id)){pending.set(id,c.e.material);return}
  const other=pending.get(id)
  pending.delete(id)
  if(other!==c.e.material)add([null,...[other,c.e.material].sort()],{inds,nc:c.t.faces[j].length})
 })
 check(!pending.size,'Incomplete interior interface.')
 return sets
}
function tessellate(sides,X,lib,budget){
 const triangles=[],samples=[]
 for(const {inds,nc} of sides){
  const type=lib.quadFace(nc,inds.length),tri=nc===3
  const n=inds.length>nc?4:tri?1:2
  budget.cells+=n*n*(tri?1:2)
  check(budget.cells<=450000,'Surface sampling budget exceeded.')
  function point(r,s){
   const shape=type.eval(tri?r:2*r-1,tri?s:2*s-1,0)
   return xyz.map(k=>inds.reduce((a,id,i)=>a+shape[i][0]*X[id][k],0))
  }
  for(const id of inds)samples.push(X[id])
  samples.push(point(tri?1/3:.5,tri?1/3:.5))
  const points=Array.from({length:n+1},(_,i)=>Array.from({length:(tri?n-i:n)+1},(_,j)=>point(i/n,j/n)))
  for(let i=0;i<n;i++)for(let j=0;j<(tri?n-i:n);j++){
   const b=points[i+1][j],c=points[i][j+1]
   triangles.push([points[i][j],b,c])
   if(!tri||i+j+1<n)triangles.push([b,points[i+1][j+1],c])
  }
 }
 return {samples,root:tree(triangles)}
}
function compare(lib,old,next){
 const A=lib.topology(old),B=lib.topology(next)
 const first=patches(A,old),last=patches(B,next)
 const budget={cells:0,tests:0}
 check(first.size===last.size,'Body interfaces or boundary ownership changed.')
 let count=0,max=0
 for(const [name,sides] of first){
  check(last.has(name),'Missing body or interface '+name)
  const a=tessellate(sides,A.X,lib,budget),b=tessellate(last.get(name),B.X,lib,budget)
  const diagonal=r=>Math.hypot(...diff(r.hi,r.lo))
  const limit=.005*Math.min(diagonal(a.root),diagonal(b.root))
  for(const [source,target] of [[a,b],[b,a]])for(const p of source.samples){
   const d=Math.sqrt(nearest(target.root,p,Infinity,budget))
   check(d<=limit,'Local geometry mismatch on '+name+' ('+d.toPrecision(4)+' mm, tolerance '+limit.toPrecision(4)+' mm).')
   count++;max=Math.max(max,d)
  }
 }
 return count+' surface samples in both directions across '+first.size+' patches. Largest sampled gap '+max.toPrecision(4)+' mm.'
}
function named(m){
 for(const q of [...m.supports||[],...m.loads||[]])
  check(!('nodes' in q)&&q.group?.trim()&&q.kind!=='nodal','Use named supports and distributed loads only. Node assignments cannot transfer.')
}
function allowed(m){
 named(m)
 for(const k of ['transient','steps','modal','gravity','inertia','equations','obstacles','contact'])
  check(!(k in m),'Unsupported mesh field '+k+'. Remove histories, body loads, contact and indexed data first.')
 for(const p of [m.props,...Object.values(m.materials||{})])if(p)
  check(!p.plastic&&!p.hyperelastic&&!p.interface&&!p.viscosity&&!p.layers,'History-dependent or complex law cannot transfer.')
 const names=new Set(m.elements.map(e=>e.material))
 check(names.size===Object.keys(m.materials||{}).length,'Each material must own a named body.')
}
function reproduce(m,geometry){
 const tools=get('../mesh/mesh-tools','GFEMMeshTools')
 let generated=tools.create(geometry)
 const signature=a=>JSON.stringify([a.nodes,a.elements.map(e=>[e.type,e.material,e.nodes])])
 const saved=signature(m)
 if(signature(generated)!==saved&&!geometry.kind)try{generated=tools.create(geometry,true)}catch(e){}
 check(signature(generated)===saved,'Geometry description does not reproduce the mesh.')
 return generated
}
function recipe(m,geometry){
 reproduce(m,geometry)
 // Changing hoop count changes the actual planar-faceted pressure walls.
 if(geometry.kind==='pipe')return JSON.stringify(['pipe',geometry.innerRadius,geometry.outerRadius,geometry.length,geometry.hoop])
 if(geometry.kind==='bore')return JSON.stringify(['bore',geometry.width,geometry.height,geometry.thickness,geometry.radius,geometry.hoop])
 const items=boxes=>boxes.map(b=>JSON.stringify([b.id??null,b.min,b.max])).sort()
 return JSON.stringify([items(geometry.boxes),items(geometry.cuts||[])])
}
function fields(o,keys){
 check(o&&typeof o==='object'&&!Array.isArray(o),'Invalid study options.')
 for(const k of Object.keys(o))check(keys.includes(k),'Unsupported study option '+k)
}
function studyInputs(s,m){
 const o=s.options
 if(s.kind==='structural'){
  fields(o,['origin'])
  if('origin' in o)check(Array.isArray(o.origin)&&o.origin.length===3&&o.origin.every(Number.isFinite),'Invalid reaction origin.')
  return
 }
 check(s.kind==='thermal','Study '+s.name+' has an unsupported analysis type. Only structural and thermal studies can transfer.')
 const keys=['k','cp','rho','alpha']
 fields(o,[...keys,'initial','reference','materials','capacity','boundaries','steps','dt','couple'])
 if('initial' in o)check(Number.isFinite(o.initial),'Use a single initial temperature. Indexed temperatures cannot transfer.')
 if('materials' in o){
  fields(o.materials,Object.keys(m.materials))
  for(const p of Object.values(o.materials))fields(p,keys)
 }
 for(const bc of o.boundaries??[]){
  fields(bc,['group','temperature','flux','h','emissivity','ambient'])
  check(typeof bc.group==='string'&&Object.hasOwn(m.groups,bc.group),'Missing thermal boundary '+bc.group)
 }
}
// Each generated Hex8 patch must still have every original quad, including
// its edge cycle. Permit reordering faces, rotating and reversing the cycle.
function completeGroups(old,generated){
 const groups=old.groups||{}
 check(Object.keys(groups).length===Object.keys(generated.groups).length,'Use only the complete generated boundaries.')
 for(const [name,faces] of Object.entries(generated.groups)){
  const pending=new Map(faces.map(q=>[key(q),q]))
  check(Object.hasOwn(groups,name),'Missing generated boundary '+name)
  for(const q of groups[name]){
   const id=key(q),face=pending.get(id)
   check(face&&face[(face.indexOf(q[0])+2)%4]===q[2],'Modified or duplicate face in '+name)
   pending.delete(id)
  }
  check(!pending.size,'Partial generated boundary '+name)
 }
}
function edit(old,a,b){
 check(a&&(a.kind==='pipe'||a.kind==='bore')&&a.kind===b?.kind,'Select a generated pipe or bored plate and keep the same recipe type.')
 const pipe=a.kind==='pipe',fixed=pipe?['length']:['width','height','thickness']
 check(fixed.every(k=>a[k]===b[k]),'Only radii and mesh divisions can change.')
 check(!old.elements.some(e=>e.props),'Remove cell property overrides before editing geometry.')
 const original=reproduce(old,a)
 completeGroups(old,original)
 const next=get('../mesh/mesh-tools','GFEMMeshTools').create(b)
 for(const name of Object.keys(original.groups))
  check(next.groups[name]?.length,'Missing replacement boundary '+name)
 for(const name of Object.keys(old.materials))
  check(Object.hasOwn(next.materials,name),'Missing replacement material '+name)
 // old is already a deep copy. Retain custom notes, refresh generator text.
 return {...old,nodes:next.nodes,elements:next.elements,groups:next.groups,
  ...(old.notes===original.notes?{notes:next.notes}:{})}
}
function measurements(lib,m,selected){
 const ctx=lib.prepare(m)
 const volume=ctx.cells.reduce((sum,c)=>sum+c.local.volume,0)
 const groups={}
 for(const [name,faces] of Object.entries(m.groups)){
  const area=faces.reduce((sum,q)=>sum+lib.area(ctx,ctx.bounds.get(key(q))),0)
  groups[name]={area,nodes:new Set(faces.flat()).size}
 }
 const forces=selected?lib.preview({...m,loads:selected.loads,supports:selected.supports}).f:ctx.expand(ctx.f)
 const scale=forces.reduce((sum,f)=>sum+Math.hypot(...f),0)
 const resultant=xyz.map(i=>forces.reduce((sum,f)=>sum+f[i],0)).map(v=>Math.abs(v)<scale*1e-13?0:v)
 return {volume,groups,resultant}
}
function editReport(lib,old,next,a,b,cases,studies,study){
 const selected=cases.find(c=>c.id===study.loadcase)
 const x=measurements(lib,old,selected),y=measurements(lib,next,selected)
 const change=(u,v)=>Number(u.toPrecision(7))+' → '+Number(v.toPrecision(7))
 const report=[a.kind==='pipe'?
  'Pipe inner radius '+change(a.innerRadius,b.innerRadius)+' mm, outer radius '+change(a.outerRadius,b.outerRadius)+' mm.':
  'Bore diameter '+change(2*a.radius,2*b.radius)+' mm.',
  'Faceted mesh volume '+change(x.volume,y.volume)+' mm³. Hoop divisions '+change(a.hoop,b.hoop)+'.']
 if(study.kind==='structural'){
  const vector=v=>'['+v.map(u=>Number(u.toPrecision(7))).join(', ')+']'
  report.push('Applied load resultant ('+(selected?.name??'part defaults')+') '+vector(x.resultant)+' → '+vector(y.resultant)+' N.')
 }
 const uses=new Map(Object.keys(x.groups).map(name=>[name,new Set()]))
 for(const c of [old,...cases]){
  for(const q of c.supports)uses.get(q.group).add('support')
  for(const q of c.loads)uses.get(q.group).add(q.kind)
 }
 for(const s of studies)for(const q of s.options.boundaries||[])uses.get(q.group).add('thermal')
 for(const [name,roles] of uses){
  const u=x.groups[name],v=y.groups[name]
  report.push(name+(roles.size?' ('+[...roles].join(', ')+')':'')+' · '+change(u.area,v.area)+' mm², '+change(u.nodes,v.nodes)+' nodes.')
 }
 report.push('Total force inputs stay fixed. Pressure and traction intensities stay fixed, so resultants may change. Check support locations, remote points and thermal inputs before applying. Recompute all dependent results.')
 return report
}
function planGeometryEdit(p,id,geometry){
 return stage(p,id,null,geometry,true)
}
function plan(p,id,replacementMesh,geometry){
 return stage(p,id,replacementMesh,geometry,false)
}
function stage(p,id,replacementMesh,geometry,editing){
 const projectAPI=get('./project','GFEMProject'),lib=get('../mechanics/elements','ElementLibrary')
 const project=projectAPI.validate(structuredClone(p)),{part,study}=projectAPI.resolve(project,id),old=part.model
 const studies=project.studies.filter(s=>s.part===part.id),cases=project.cases.filter(c=>c.part===part.id)
 check(!part.bodyOf,'Cell material subdivisions must be rebuilt explicitly after remeshing.')
 allowed(old)
 for(const c of cases){
  named(c)
  check(!('gravity' in c),'Body acceleration in case '+c.name+' cannot transfer.')
 }
 for(const s of studies)studyInputs(s,old)
 const original=part.geometry
 let next
 if(editing){
  next=edit(old,original,geometry)
  part.geometry=structuredClone(geometry)
 }else{
  lib.topology(replacementMesh)
  allowed(replacementMesh)
  const desc=geometry??original
  const before=original==null?null:recipe(old,original)
  if(desc!=null){
   const after=recipe(replacementMesh,desc)
   check(before===null||before===after,'Geometry dimensions, hoop divisions, cuts or body identities changed.')
   part.geometry=structuredClone(desc)
  }
  next=get('./regions','GFEMRegions').remesh(old,replacementMesh,lib.topology)
  for(const k of ['name','notes','type','mode']){
   if(Object.hasOwn(old,k))next[k]=old[k]
   else delete next[k]
  }
 }
 part.model=next
 projectAPI.validate(project)
 for(const s of studies)studyInputs(s,next)
 const details=editing?editReport(lib,old,next,original,geometry,cases,studies,study):[compare(lib,old,next)]
 if(!editing)lib.prepare(next)
 const report=[
  part.name+' · '+old.nodes.length+' → '+next.nodes.length+' nodes, '+old.elements.length+' → '+next.elements.length+' elements.',
  'Matched '+Object.keys(next.materials).length+' named materials and '+Object.keys(next.groups).length+' boundary groups.',
  'Kept '+cases.length+' load cases and '+studies.length+' studies. Original materials and conditions retained.',
  ...details
 ]
 if(!editing)report.push('Replacement assignments discarded. Sampled agreement is approximate. Review geometry and assignments, then recompute dependent results.')
 return {project,report}
}
const api={plan,planGeometryEdit}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMRemesh=api
})()

