// Conservative selection transfer for named 3-D solid meshes.
;(()=>{
'use strict'
const shapes=typeof module!=='undefined'?require('../mesh/shapes'):Shapes
const key=q=>q.slice().sort((a,b)=>a-b).join(',')
function check(ok,message){if(!ok)throw Error(message)}

// Midside i belongs to corner i -> i+1. Reversing a cycle shifts that
// edge index by one. An optional quadrilateral center stays fixed.
function trace(a,b,n,reverse){
 if(a.length!==b.length)return false
 if(n===2)return a[0]===b[+reverse]&&a[1]===b[1-reverse]&&a[2]===b[2]
 const start=b.indexOf(a[0])
 if(start<0||start>=n)return false
 for(let i=0;i<n;i++){
  const j=(start+n+(reverse?-i:i))%n
  if(a[i]!==b[j]||a[n+i]!==b[n+(j+n-reverse)%n])return false
 }
 return a[2*n]===b[2*n]
}
function checkPair(a,b){
 check(a.nc===b.nc&&trace(a.inds,b.inds,a.nc,true),
  'Nonconforming interface. Check opposite orientation, corner cycles and higher-order nodes.')
}

const axes=[0,1,2],rules=new Map()
function signature(X,sides){
 const lo=axes.map(()=>Infinity),hi=axes.map(()=>-Infinity),center=axes.slice().fill(0),normal=axes.slice().fill(0)
 let area=0
 for(const {inds,nc} of sides){
  const points=inds.map(i=>X[i])
  for(const p of points)for(const d of axes){
   lo[d]=Math.min(lo[d],p[d])
   hi[d]=Math.max(hi[d],p[d])
  }
  const t=shapes[(nc===3?'Tri':'Quad')+inds.length]
  if(!rules.has(t))rules.set(t,t.quad.map(([r,s,z,w])=>[w,t.eval(r,s,z)]))
  for(const [w,N] of rules.get(t)){
   const at=k=>axes.map(d=>points.reduce((v,p,i)=>v+p[d]*N[i][k],0))
   const p=at(0),[a,b,c]=at(1),[x,y,z]=at(2)
   const v=[b*z-c*y,c*x-a*z,a*y-b*x],da=w*Math.hypot(...v)
   check(da>0&&Number.isFinite(da),'Degenerate boundary.')
   area+=da
   for(const d of axes){center[d]+=p[d]*da;normal[d]+=v[d]*w}
  }
 }
 check(area>0&&Number.isFinite(area),'Empty or invalid region.')
 const size=Math.hypot(...axes.map(d=>hi[d]-lo[d]))
 return {size,area,lo,hi,center:center.map(x=>x/area),normal:normal.map(x=>x/area)}
}
// Approximate checks, not a proof of geometric identity. Use each patch's
// own scale so a large body cannot mask a mismatch on a small support.
function matches(a,b){
 return Math.abs(a.area-b.area)<=.01*a.area&&axes.every(d=>
  Math.abs(a.normal[d]-b.normal[d])<=.01&&
  ['lo','hi','center'].every(k=>Math.abs(a[k][d]-b[k][d])<=.005*a.size))
}
function regions(model,topology){
 const {X,cells,bounds}=topology(model)
 const elasticPin=model.contact?.method==='hard'&&!model.steps?.restart
 check((elasticPin||!model.obstacles&&!model.steps)&&!model.inertia&&!model.transient&&!model.equations?.length&&!model.gravity,'Transfer excludes time histories, equations and body loads.')
 for(const q of [...model.supports||[],...model.loads||[]])
  check(q.group?.trim()&&q.kind!=='nodal','Transfer requires named boundary selections without nodal loads.')
 const bodies=new Map(),groups=new Map(),used=new Set()
 for(const {e,t,ns} of cells){
  check(t.dim===3&&e.material?.trim()&&!e.props,'Transfer requires named solid materials without cell overrides.')
  if(!bodies.has(e.material))bodies.set(e.material,new Map())
  // Cancel interior faces within each material, retaining material interfaces.
  const skin=bodies.get(e.material)
  t.faceNodes.forEach((side,i)=>{
   const inds=side.map(j=>ns[j]),id=key(inds)
   if(!skin.delete(id))skin.set(id,{inds,nc:t.faces[i].length})
  })
 }
 for(const [name,parts] of Object.entries(model.groups||{})){
  check(name.trim()&&parts.length,'Use nonempty named regions.')
  const sides=parts.map(q=>{
   const id=key(q),side=bounds.get(id)
   check(side&&(trace(q,side.inds,side.nc,false)||trace(q,side.inds,side.nc,true)),
    name+' requires complete exterior faces in valid trace order.')
   check(!used.has(id),'Duplicate or overlapping boundary in '+name)
   used.add(id)
   return side
  })
  groups.set(name,signature(X,sides))
 }
 check(groups.size,'No named boundary groups.')
 for(const [name,skin] of bodies)bodies.set(name,signature(X,skin.values()))
 return {groups,bodies}
}
function compare(a,b,kind){
 check(a.size===b.size,'Different '+kind+' names.')
 // Sweep along the widest centroid axis to narrow the ambiguity search.
 const span=axes.map(d=>{
  const x=Array.from(b.values(),s=>s.center[d])
  return Math.max(...x)-Math.min(...x)
 })
 const d=span.indexOf(Math.max(...span)),sorted=[...b].sort((x,y)=>x[1].center[d]-y[1].center[d])
 for(const [name,shape] of a){
  check(b.has(name),'Missing '+kind+' '+name)
  check(matches(shape,b.get(name)),'Geometry mismatch for '+kind+' '+name)
  const x=shape.center[d],tol=.005*shape.size
  let lo=0,hi=sorted.length
  while(lo<hi){
   const mid=(lo+hi)>>1
   if(sorted[mid][1].center[d]<x-tol)lo=mid+1
   else hi=mid
  }
  for(let j=lo;j<sorted.length&&sorted[j][1].center[d]<=x+tol;j++){
   const [other,candidate]=sorted[j]
   if(name!==other)check(!matches(shape,candidate),'Ambiguous '+kind+' match for '+name+' and '+other)
  }
 }
}
function remesh(old,next,topology){
 const a=regions(old,topology),b=regions(next,topology)
 compare(a.groups,b.groups,'boundary')
 compare(a.bodies,b.bodies,'material')
 const result=structuredClone(next)
 for(const k of ['props','materials','supports','loads','solver','modal','contact','obstacles','steps']){
  if(Object.hasOwn(old,k))result[k]=structuredClone(old[k])
  else delete result[k]
 }
 topology(result)
 return result
}
const api={checkPair,remesh}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMRegions=api
})()
