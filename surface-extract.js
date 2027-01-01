// Extract a simplicial complex by contracting edges whose local lattice
// representatives agree. Keep the input orientation and the full edge link.
;(()=>{
'use strict'
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const norm=a=>Math.sqrt(dot(a,a))
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
const blend=(p,q,t)=>p.map((x,i)=>x+t*(q[i]-x))
const dist=(p,q)=>norm(sub(p,q))
const normal=(a,b,c)=>cross(sub(b,a),sub(c,a))
function triangleScore(a,b,c){
 const u=sub(b,a),v=sub(c,b),w=sub(a,c)
 return Math.min(1,2*Math.sqrt(3)*norm(cross(u,v))/(dot(u,u)+dot(v,v)+dot(w,w)))
}
function score(points){
 const n=points.length
 if(n===3)return triangleScore(points[0],points[1],points[2])
 const sides=points.map((p,i)=>sub(points[(i+1)%n],p))
 const size=sides.reduce((s,e)=>s+dot(e,e),0)
 const corners=sides.map((e,i)=>cross(e,sides[(i+1)%4]))
 const mean=blend(corners[0],corners[2],.5)
 return Math.min(1,...corners.map(v=>4*dot(v,mean)/(size*norm(mean))))
}
function extract(mesh,T,P,h,closest){
 const X=mesh.vertices.slice(),F=mesh.faces.slice(),n=X.length
 const flags=T.flags,targets=X.map((_,i)=>[P[3*i],P[3*i+1],P[3*i+2]])
 const cells=X.map(()=>new Set()),size=X.map(()=>1)
 const features=X.map(()=>new Set())
 for(const {a,b,feature} of T.edges)if(feature){features[a].add(b);features[b].add(a)}
 F.forEach((face,id)=>face.forEach(i=>cells[i].add(id)))
 // Preserve first-encounter order for cost ties and centroid sums. Two
 // scratch rings allow collapse to inspect both endpoints simultaneously.
 const ring=[],other=[],seen=new Uint32Array(n)
 let stamp=0
 function adjacent(i,nodes=ring){
  nodes.length=0
  seen[i]=++stamp
  for(const id of cells[i])for(const j of F[id])if(seen[j]!==stamp){
   seen[j]=stamp
   nodes.push(j)
  }
  return nodes
 }
 function safe(i,j,p,minQ=.045){
  for(const id of cells[i]){
   const f=F[id]
   if(f.includes(j))continue
   const a=X[f[0]],b=X[f[1]],c=X[f[2]]
   const x=f[0]===i?p:a,y=f[1]===i?p:b,z=f[2]===i?p:c
   const u=normal(a,b,c),v=normal(x,y,z)
   if(!(dot(u,v)>.6*norm(u)*norm(v))||triangleScore(x,y,z)<Math.min(minQ,triangleScore(a,b,c)*.8))return false
  }
  return true
 }
 function collapse(a,b){
  if(!cells[a].size||!cells[b].size)return false
  if(flags[b]>flags[a])[a,b]=[b,a]
  if(flags[b]===2||flags[b]&&!features[a].has(b))return false
  let common=0,links=0
  const neighbors=adjacent(a)
  if(!neighbors.includes(b))return false
  for(const id of cells[b])if(cells[a].has(id))common++
  adjacent(b,other)
  for(const i of neighbors)if(i!==b&&seen[i]===stamp)links++
  if(common!==links||cells[a].size+cells[b].size<=2*common)return false
  // Reject duplicate faces after collapse (e.g. a tetrahedron).
  const keys=new Set()
  for(const k of [a,b])for(const i of cells[k]){
   if(cells[a].has(i)&&cells[b].has(i))continue
   const f=F[i],x=f[0]===k?f[1]:f[0],y=f[2]===k?f[1]:f[2]
   const key=Math.min(x,y)*n+Math.max(x,y)
   if(keys.has(key))return false
   keys.add(key)
  }
  const factor=size[b]/(size[a]+size[b])
  const fixed=flags[a]&&(flags[a]===2||!flags[b])
  const target=fixed?targets[a]:blend(targets[a],targets[b],factor)
  const mid=blend(X[a],X[b],factor)
  // On a feature chain keep one original station. Never drag a crease
  // into the interior, or move a corner while absorbing a nearby vertex.
  const choices=fixed?[X[a]]:flags[a]?[X[a],X[b]].sort((x,y)=>dist(x,target)-dist(y,target)):
    [closest(mid),X[a],X[b]]
  const p=choices.find(q=>safe(a,b,q)&&safe(b,a,q))
  if(!p)return false
  for(const id of [...cells[b]]){
   const face=F[id]
   if(cells[a].has(id)){
    for(const j of face)cells[j].delete(id)
    F[id]=null
   }else{
    cells[a].add(id);F[id]=face.map(i=>i===b?a:i)
   }
  }
  for(const k of features[b]){
   features[k].delete(b)
   if(k!==a){features[k].add(a);features[a].add(k)}
  }
  X[a]=p;size[a]+=size[b];targets[a]=target
  cells[b].clear()
  return true
 }
 function cost(i,j){
  const edge=dist(X[i],X[j])/h,origin=dist(targets[i],targets[j])/h
  if(edge>1.12)return Infinity
  if(origin<.54)return origin+.08*edge
  return edge<.44?1+edge:Infinity
 }
 for(let round=0;round<15;round++){
  const queue=[]
  for(let i=0;i<n;i++)for(const j of adjacent(i))if(j>i){
   const w=cost(i,j)
   if(isFinite(w))queue.push([w,i,j])
  }
  queue.sort((a,b)=>a[0]-b[0])
  let count=0
  for(const [,i,j] of queue)if(isFinite(cost(i,j))&&collapse(i,j))count++
  if(!count)break
 }
 // Move surviving representatives toward their lattice sites with
 // orientation checks; near irregular vertices blend towards the one-ring.
 for(let step=0;step<3;step++)for(let i=0;i<n;i++)if(cells[i].size&&!flags[i]){
  const center=[0,0,0],nodes=adjacent(i)
  for(const k of nodes)for(let d=0;d<3;d++)center[d]+=X[k][d]/nodes.length
  const goal=blend(targets[i],center,.24)
  for(const t of [.72,.33,.12]){
   const y=closest(blend(X[i],goal,t))
   if(safe(i,-1,y,.3)){X[i]=y;break}
  }
 }
 const vertices=[],field=[],remap=new Int32Array(n)
 cells.forEach((s,i)=>{
  if(s.size){remap[i]=vertices.length;vertices.push(X[i]);field.push(...T.field.subarray(3*i,3*i+3))}
 })
 const faces=F.filter(Boolean).map(f=>f.map(i=>remap[i]))
 return {vertices,faces,field:Float64Array.from(field)}
}
const api={extract,score,dist}
if(typeof module!=='undefined')module.exports=api
else globalThis.SurfaceExtract=api
})()
