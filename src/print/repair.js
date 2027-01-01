// Exact welding only. Never bridge gaps or infer which shells enclose others.
;(()=>{
'use strict'
const audit=typeof module!=='undefined'&&module.exports?require('./audit'):globalThis.PrintAudit
const sub=(a,b)=>a.map((x,i)=>x-b[i])
const triple=t=>Array.isArray(t)&&t.length===3
const flip=t=>[t[0],t[2],t[1]]

function clean(mesh,changes){
 const {vertices,faces}=mesh||{}
 if(!Array.isArray(vertices)||!Array.isArray(faces)||!vertices.length||!faces.length)
  throw Error('Repair requires vertices and triangles.')
 if(vertices.length>100000||faces.length>200000)
  throw Error('Repair limit is 100,000 vertices and 200,000 triangles.')
 const points=[],positions=new Map(),index=[]
 for(const p of vertices){
  if(!triple(p)||![...p].every(Number.isFinite))throw Error('Invalid vertex coordinates.')
  const key=p.join(',')
  if(!positions.has(key))positions.set(key,points.push(p.slice())-1)
  index.push(positions.get(key))
 }
 const triangles=[],seen=new Set(),used=new Uint8Array(points.length)
 let duplicates=0,degenerate=0
 for(const f of faces){
  if(!triple(f)||![...f].every(i=>Number.isInteger(i)&&i>=0&&i<index.length))
   throw Error('Invalid triangle indices.')
  const t=f.map(i=>index[i])
  const [a,b,c]=t.map(i=>points[i])
  const [x,y,z]=sub(b,a),[u,v,w]=sub(c,a)
  const area2=Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)
  const scale=Math.max(Math.hypot(x,y,z),Math.hypot(u,v,w),Math.hypot(...sub(c,b)))
  if(!Number.isFinite(area2)||!Number.isFinite(scale))throw Error('Triangle exceeds numeric range.')
  // Same relative tolerance as PrintAudit, independent of the part's overall size.
  if(area2<=64*Number.EPSILON*scale*scale){degenerate++;continue}
  const key=t.slice().sort((a,b)=>a-b).join(',')
  if(seen.has(key)){duplicates++;continue}
  seen.add(key)
  triangles.push(t)
  for(const i of t)used[i]=1
 }
 if(!triangles.length)throw Error('No usable triangles remain after repair.')
 const compact=[],remap=[]
 for(let i=0;i<points.length;i++)if(used[i])remap[i]=compact.push(points[i])-1
 if(vertices.length>points.length)changes.push('Merged '+(vertices.length-points.length)+' duplicate vertices.')
 if(degenerate)changes.push('Removed '+degenerate+' degenerate triangles.')
 if(duplicates)changes.push('Removed '+duplicates+' duplicate triangles.')
 if(points.length>compact.length)changes.push('Removed '+(points.length-compact.length)+' unused vertices.')
 return {name:mesh.name,vertices:compact,faces:triangles.map(t=>t.map(i=>remap[i]))}
}

function orient(faces){
 // Signed one-based face IDs encode edge traversal. Each edge is processed
 // once, even if arbitrarily many triangles share it.
 const edges=new Map(),adj=faces.map(()=>[]),blocked=new Uint8Array(faces.length)
 for(let i=0;i<faces.length;i++){
  const t=faces[i]
  for(let k=0;k<3;k++){
   const a=t[k],b=t[(k+1)%3],key=Math.min(a,b)*100000+Math.max(a,b)
   if(!edges.has(key))edges.set(key,[])
   edges.get(key).push(a<b?i+1:-i-1)
  }
 }
 for(const ids of edges.values()){
  if(ids.length>2)for(const id of ids)blocked[Math.abs(id)-1]=1
  if(ids.length!==2)continue
  const [a,b]=ids,sign=Math.sign(a)===Math.sign(b)?-1:1
  adj[Math.abs(a)-1].push(sign*Math.abs(b))
  adj[Math.abs(b)-1].push(sign*Math.abs(a))
 }
 const direction=new Int8Array(faces.length)
 let changed=0
 for(let i=0;i<faces.length;i++){
  if(direction[i])continue
  const queue=[i]
  direction[i]=1
  let balance=0,conflict=false
  for(let k=0;k<queue.length;k++){
   const j=queue[k]
   if(blocked[j])conflict=true
   balance+=direction[j]
   for(const id of adj[j]){
    const next=Math.abs(id)-1,want=direction[j]*Math.sign(id)
    if(!direction[next]){
     direction[next]=want
     queue.push(next)
    }else if(direction[next]!==want)conflict=true
   }
  }
  if(conflict)continue
  // Preserve the majority winding in each orientable patch.
  const keep=balance<0?-1:1
  for(const j of queue)if(direction[j]!==keep){
   faces[j]=flip(faces[j])
   changed++
  }
 }
 return changed
}

function repair(input){
 const changes=[],warnings=[]
 const mesh=clean(input,changes)
 let changed=orient(mesh.faces)
 const report=audit.check(mesh)
 if(report.components===1&&report.reversedComponents===1){
  mesh.faces=mesh.faces.map(flip)
  changed=mesh.faces.length-changed
 }else if(report.components>1){
  warnings.push('Multiple shells detected. Check nesting and orientation manually. Inward shells may be cavities.')
 }
 if(changed)changes.push('Corrected winding on '+changed+' triangles.')
 if(report.openEdges)warnings.push('Open edges remain. Repair does not fill holes.')
 if(report.nonManifold||report.nonManifoldVertices||report.windingEdges)
  warnings.push('Non-manifold geometry or conflicting winding requires manual repair.')
 return {mesh,changes,warnings}
}
globalThis.PrintRepair={repair}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintRepair
})()
