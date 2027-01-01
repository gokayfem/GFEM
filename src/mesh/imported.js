;(function(){
"use strict"
const check=(ok,message)=>{if(!ok)throw Error(message)}
const vec=(a,n,test=Number.isFinite)=>Array.isArray(a)&&a.length===n&&Array.from(a).every(test)
const norm=v=>Math.hypot(...v)
const minus=(a,b)=>a.map((x,i)=>x-b[i])
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const zero=[0,0,0]
const faces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]]
const key=q=>q.slice().sort((a,b)=>a-b).join(',')
function wrench(X,f){
 const F=zero.slice(),T=zero.slice()
 for(let i=0;i<X.length;i++){
  const t=cross(X[i],f[i])
  for(let d=0;d<3;d++){F[d]+=f[i][d];T[d]+=t[d]}
 }
 check([...F,...T].every(Number.isFinite),'Force or moment overflow.')
 return [F,T]
}

// Check all six rigid-body modes of each connected component before factorization.
function checkMotion(nodes,X,fix){
 const x0=X[nodes[0]],basis=[]
 let L=0
 for(const i of nodes)L=Math.max(L,norm(minus(X[i],x0)))
 check(L>0&&Number.isFinite(L),'Invalid component extent.')
 for(const i of nodes){
  const p=minus(X[i],x0).map(v=>v/L)
  for(let d=0;d<3;d++)if(fix[3*i+d]){
   const axis=zero.slice();axis[d]=1
   let row=[...axis,...cross(p,axis)]
   for(let pass=0;pass<2;pass++)for(const v of basis){
    const dot=v.reduce((s,x,j)=>s+x*row[j],0)
    row=row.map((x,j)=>x-dot*v[j])
   }
   const len=norm(row)
   if(len>1e-10)basis.push(row.map(x=>x/len))
   if(basis.length===6)return
  }
 }
 throw Error('Insufficient supports on component containing node index '+nodes[0]+': '+(6-basis.length)+' free rigid-body mode(s).')
}

// Reverse Cuthill–McKee. Keep the original numbering if its band is no wider.
function numbering(X,H,adj,fix){
 const byDegree=(a,b)=>adj[a].size-adj[b].size||a-b
 const ids=X.map((_,i)=>i),seen=new Set(),order=[]
 for(const root of ids.slice().sort(byDegree)){
  if(seen.has(root))continue
  check(adj[root].size,'Unreferenced mesh node '+root+'.')
  const queue=[root]
  seen.add(root)
  for(const i of queue)for(const j of [...adj[i]].sort(byDegree)){
   if(!seen.has(j)){seen.add(j);queue.push(j)}
  }
  checkMotion(queue,X,fix)
  order.push(...queue.reverse())
 }
 const inverse=[]
 order.forEach((i,j)=>inverse[i]=j)
 function band(map){
  let span=0
  for(const cell of H){
   const h=cell.map(i=>map[i])
   span=Math.max(span,Math.max(...h)-Math.min(...h))
  }
  return 3*(1+span)
 }
 const original=band(ids),candidate=band(inverse),reordered=candidate<original
 const bandwidth=Math.min(original,candidate),nd=3*X.length
 check(nd*bandwidth<=4e6&&nd*bandwidth**2<=9e8,
  'Mesh exceeds browser band solver limits ('+nd+' DOFs, bandwidth '+bandwidth+'). Coarsen the mesh.')
 return {order:reordered?order:ids,inverse:reordered?inverse:ids,bandwidth,reordered}
}

function runImported(runtime,m,config,{assembleDynamic=false}={}){
 const {X,H,regions,surfaces}=m||{}, {materials,supports,loads}=config||{}
 // Reject unimplemented actions before assembly. Otherwise a plausible
 // solution can be returned for a different load case or formulation.
 function fields(obj,allowed,path){
  check(obj&&typeof obj==='object'&&!Array.isArray(obj),'Expected an object at '+path+'.')
  for(const k of Object.keys(obj))check(allowed.includes(k),'Unsupported field '+path+'.'+k+'.')
 }
 const keys=['materials','supports','loads','hexI']
 if(assembleDynamic)keys.push('dynamic')
 fields(config,keys,'config')
 check(!Object.hasOwn(config,'hexI')||typeof config.hexI==='boolean','hexI must be true or false.')
 check(Array.isArray(X)&&X.length>=8&&X.length<=12000&&Array.isArray(H)&&H.length&&H.length<=10000,
  'Expected a Hex8 mesh with up to 12,000 nodes and 10,000 cells.')
 check(Array.isArray(regions)&&regions.length===H.length&&materials&&surfaces,'Check regions, materials and surface groups.')
 check(Array.isArray(supports)&&supports.length<=64&&Array.isArray(loads)&&loads.length<=32,'Use up to 64 supports and 32 surface loads.')
 supports.forEach((s,i)=>fields(s,['side','motion'],'supports['+i+']'))
 loads.forEach((l,i)=>fields(l,['side','params'],'loads['+i+']'))
 for(const p of X)check(vec(p,3),'Invalid node coordinates.')
 const nd=3*X.length,adj=X.map(()=>new Set()),boundary=new Map(),material=[]
 const index=i=>Number.isInteger(i)&&i>=0&&i<X.length
 for(const [e,h] of H.entries()){
  check(vec(h,8,index)&&new Set(h).size===8,'Invalid Hex8 connectivity at cell '+e+'.')
  for(const i of h)for(const j of h)if(i!==j)adj[i].add(j)
  for(const face of faces){
   const q=face.map(j=>h[j]),id=key(q)
   check(boundary.get(id)!==null,'Non-manifold mesh face.')
   boundary.set(id,boundary.has(id)?null:q)
  }
  const name=regions[e],p=typeof name==='string'&&Object.hasOwn(materials,name)&&materials[name]
  check(vec(p,4)&&p[0]>0&&p[1]>-1&&p[1]<.5&&p[3]>=0,'Missing or invalid material for region '+name+'.')
  material.push(p.slice())
 }
 function patch(side){
  const quads=typeof side==='string'&&Object.hasOwn(surfaces,side)&&surfaces[side]
  check(Array.isArray(quads)&&quads.length&&quads.length<=boundary.size,'Unknown or empty surface '+side+'.')
  const used=new Set()
  for(const q of quads){
   check(vec(q,4,index),'Invalid quadrilateral on '+side+'.')
   const id=key(q),face=boundary.get(id)
   check(face&&!used.has(id)&&q.every((j,k)=>j===face[(face.indexOf(q[0])+k)%4]),
    'Expected distinct outward boundary quads on '+side+'.')
   used.add(id)
  }
  return quads.flat()
 }
 const fix=new Uint32Array(nd),prescribed=new Float64Array(nd)
 for(const {side,motion} of supports){
  check(vec(motion,3,v=>v===null||Number.isFinite(v)),'Invalid support motion on '+side+'.')
  for(const i of patch(side))motion.forEach((v,d)=>{
   if(v===null)return
   const j=3*i+d
   check(!fix[j]||prescribed[j]===v,'Conflicting supports on '+side+' at node index '+i+', axis '+'XYZ'[d]+'.')
   fix[j]=1;prescribed[j]=v
  })
 }
 const {order,inverse,bandwidth,reordered}=numbering(X,H,adj,fix)
 const Y=X.map(p=>minus(p,X[0])),length=Math.max(...Y.map(norm))
 check(Number.isFinite(length),'Invalid mesh extent.')
 const x=new Float64Array(order.flatMap(i=>Y[i])),h=new Uint32Array(H.flatMap(cell=>cell.map(i=>inverse[i])))
 const permute=a=>a.map((_,j)=>a[3*order[Math.floor(j/3)]+j%3])
 const vectors=a=>inverse.map(i=>[a[3*i],a[3*i+1],a[3*i+2]])
 const flat=new Float64Array(nd),patterns=[]
 const applied=loads.map(({side,params})=>{
  check(vec(params,7)&&[0,1,2,3,4].includes(params[0]),'Invalid load parameters on '+side+'.')
  const q=new Uint32Array(patch(side).map(i=>inverse[i])),out=new Float64Array(nd+4)
  runtime.call('gfem_load',x,q,new Float64Array(params),out)
  const center=X[0].map((v,d)=>v+out[d+1])
  const nodal=out.subarray(4)
  if(assembleDynamic)patterns.push(nodal)
  for(let i=0;i<nd;i++)flat[i]+=nodal[i]
  return {area:out[0],center,actual:wrench(X,vectors(nodal))}
 })
 const f=vectors(flat),force=wrench(X,f),fixed=permute(fix),props=new Float64Array(material.flat())
 const k=new Float64Array(nd*bandwidth),b=new Float64Array(nd)
 const g=new Float64Array((config.hexI?425:200)*H.length),u=new Float64Array(nd),internal=new Float64Array(nd),samples=new Float64Array(64*H.length+1)
 if(config.hexI&&assembleDynamic)throw Error('Enhanced Hex8 is static only.')
 const mass=new Float64Array(assembleDynamic?k.length:0)
 try{runtime.call(config.hexI?'gfem_build_i':'gfem_build',x,h,props,k,mass,b,g)}
 catch(err){throw Error(err.message+'. Check for inverted, distorted or degenerate elements.')}
 if(assembleDynamic)return {m:{...m,material},patterns,fixed,prescribed,k,mass,h,props,g,vectors,bandwidth}
 const fac=new Float64Array(k.length)
 try{runtime.call('gfem_prepare',k,fixed,fac)}
 catch(err){throw Error(err.message+'. Check supports, connectivity and stiffness conditioning.')}
 runtime.call('gfem_rhs',k,fac,fixed,b,flat,permute(prescribed),u)
 runtime.call(config.hexI?'gfem_sample_i':'gfem_sample',h,props,g,u,internal,samples)
 const U=vectors(u),R=vectors(internal),shared=[],vm=[],sxx=[]
 let maxGrad=0,volume=0,res=0,scale=1
 for(let i=0;i<X.length;i++){
  for(let d=0;d<3;d++){
   const j=3*i+d
   R[i][d]-=f[i][d]
   if(!fix[j]){res=Math.hypot(res,R[i][d]);R[i][d]=0}
   else if(f[i][d]!==0)shared.push(j)
  }
  scale+=norm(f[i])+norm(R[i])
 }
 for(let q=0;q<8*H.length;q++){
  volume+=g[25*q+24]
  sxx.push(samples[8*q]);vm.push(samples[8*q+6]);maxGrad=Math.max(maxGrad,samples[8*q+7])
 }
 const reaction=wrench(X,R),defect=force.map((a,i)=>norm(a.map((v,j)=>v+reaction[i][j])))
 // Check moments about a mesh point to avoid magnifying roundoff for translated parts.
 const moment=wrench(Y,R.map((r,i)=>r.map((v,d)=>v+f[i][d])))[1]
 check(Number.isFinite(scale)&&Math.max(res,defect[0],norm(moment)/length)<1e-7*scale,'Residual or reaction balance failed.')
 return {hexI:config.hexI,m:{...m,material},U,R,f,fix,prescribed,applied,force,reaction,shared,res,defect,scale,length,
  bandwidth,reordered,samples,vm,sxx,maxGrad,volume,energy:samples.at(-1)}
}
if(typeof module!=='undefined'&&module.exports)module.exports={runImported}
else globalThis.runImported=runImported
})()

