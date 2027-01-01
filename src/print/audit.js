// Indexed triangles in mm. This gate checks topology and orientation only.
// Also check intersections and the target format's coordinate precision before
// export. No containment inference: inward shells (even cavities) are rejected.
;(()=>{
'use strict'
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
const triple=a=>Array.isArray(a)&&a.length===3

function check(mesh){
 const errors=[],warnings=[],badFaces=[]
 const r={ok:false,errors,warnings,badFaces,area:0,volume:0,dimensions:[0,0,0],
  components:0,openEdges:0,nonManifold:0,nonManifoldVertices:0,windingEdges:0,
  degenerates:0,duplicates:0,invalidFaces:0,reversedComponents:0}
 const {vertices:v,faces:f}=mesh||{}
 if(!Array.isArray(v)||!Array.isArray(f)||!v.length||!f.length){
  errors.push('Expected vertices and triangle faces.')
  return r
 }
 const valid=new Uint8Array(v.length),bad=new Uint8Array(f.length)
 const incident=new Array(v.length),neighbors=new Array(f.length)
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 const seen=new Map(),edges=new Map()
 let invalid=0
 for(let i=0;i<v.length;i++){
  const p=v[i]
  if(triple(p)&&[p[0],p[1],p[2]].every(Number.isFinite))valid[i]=1
  else invalid++
 }
 if(invalid)errors.push(invalid+' vertices with invalid XYZ coordinates.')
 const index=i=>Number.isInteger(i)&&valid[i]===1
 for(let i=0;i<f.length;i++){
  const t=f[i]
  if(!triple(t)||!index(t[0])||!index(t[1])||!index(t[2])){
   bad[i]=1
   r.invalidFaces++
   continue
  }
  const [a,b,c]=t.map(j=>v[j])
  const u=sub(b,a),w=sub(c,a),normal=cross(u,w)
  const twice=Math.hypot(...normal)
  const scale=Math.max(Math.hypot(...u),Math.hypot(...w),Math.hypot(...sub(c,b)))
  if(!Number.isFinite(twice)||!(twice>64*Number.EPSILON*scale*scale)){
   bad[i]=1
   r.degenerates++
   continue
  }
  const key=t.slice().sort((x,y)=>x-y).join(',')
  if(seen.has(key)){
   bad[i]=bad[seen.get(key)]=1
   r.duplicates++
  }else seen.set(key,i)
  r.area+=twice/2
  neighbors[i]=[]
  for(let k=0;k<3;k++){
   const x=t[k],y=t[(k+1)%3]
   if(!incident[x])incident[x]=[]
   incident[x].push(i)
   const id=Math.min(x,y)+','+Math.max(x,y)
   if(!edges.has(id))edges.set(id,[])
   // Sign stores traversal direction and the offset keeps face zero signed.
   edges.get(id).push(x<y?i+1:-i-1)
  }
 }
 if(r.invalidFaces)errors.push(r.invalidFaces+' invalid triangles or vertex indices.')
 if(r.degenerates)errors.push(r.degenerates+' degenerate or numerically unsafe triangles.')
 if(r.duplicates)errors.push(r.duplicates+' duplicate triangles.')
 const branching=new Set()
 for(const [edge,ids] of edges){
  const first=Math.abs(ids[0])-1
  for(let k=1;k<ids.length;k++){
   const other=Math.abs(ids[k])-1
   neighbors[first].push(other)
   neighbors[other].push(first)
  }
  if(ids.length===1)r.openEdges++
  else if(ids.length>2){
   r.nonManifold++
   for(const x of edge.split(','))branching.add(Number(x))
  }else if((ids[0]>0)===(ids[1]>0))r.windingEdges++
  else continue
  for(const id of ids)bad[Math.abs(id)-1]=1
 }
 if(r.openEdges)errors.push(r.openEdges+' open edges.')
 if(r.nonManifold)errors.push(r.nonManifold+' non-manifold edges.')
 if(r.windingEdges)errors.push(r.windingEdges+' edges with inconsistent winding.')

 // A vertex needs one connected fan, even when every edge has two faces.
 // Each triangle participates in at most three fan traversals.
 const mark=new Uint32Array(f.length),positions=new Map()
 let coincident=0
 for(let x=0;x<v.length;x++){
  const fan=incident[x]
  if(!fan)continue
  for(let k=0;k<3;k++){
   lo[k]=Math.min(lo[k],v[x][k])
   hi[k]=Math.max(hi[k],v[x][k])
  }
  const key=v[x].join(',')
  if(positions.has(key)){
   coincident++
   for(const i of fan)bad[i]=1
   const other=positions.get(key)
   if(other!==null)for(const i of incident[other])bad[i]=1
   positions.set(key,null)
  }else positions.set(key,x)
  const queue=[fan[0]]
  mark[fan[0]]=x+1
  for(let k=0;k<queue.length;k++){
   for(const i of neighbors[queue[k]])if(mark[i]!==x+1&&f[i].includes(x)){
    mark[i]=x+1
    queue.push(i)
   }
  }
  if(branching.has(x)||queue.length!==fan.length){
   r.nonManifoldVertices++
   for(const i of fan)bad[i]=1
  }
 }
 if(coincident)errors.push(coincident+' coincident vertices with separate indices.')
 if(r.nonManifoldVertices)errors.push(r.nonManifoldVertices+' non-manifold vertices.')
 if(positions.size)r.dimensions=sub(hi,lo)

 // Translate each shell independently to reduce cancellation far from zero.
 // Never let a larger positive shell conceal a reversed or flat one.
 mark.fill(0)
 let flat=0
 for(let i=0;i<f.length;i++){
  if(!neighbors[i]||mark[i])continue
  r.components++
  const origin=v[f[i][0]],queue=[i]
  mark[i]=1
  let sum=0,magnitude=0,clean=true
  for(let k=0;k<queue.length;k++){
   const j=queue[k]
   if(bad[j])clean=false
   const [a,b,c]=f[j].map(x=>v[x])
   const p=sub(a,origin),n=cross(sub(b,a),sub(c,a))
   for(let d=0;d<3;d++){
    const term=p[d]*n[d]
    sum+=term
    magnitude+=Math.abs(term)
   }
   for(const next of neighbors[j])if(!mark[next]){
    mark[next]=1
    queue.push(next)
   }
  }
  r.volume+=sum/6
  if(!clean)continue // Signed volume is meaningful only for closed oriented shells.
  if(!Number.isFinite(sum)||Math.abs(sum)<=64*Number.EPSILON*magnitude||sum/6===0)flat++
  else if(sum<0)r.reversedComponents++
  else continue
  for(const j of queue)bad[j]=1
 }
 if(flat)errors.push(flat+' shells with zero or indeterminate volume.')
 if(r.reversedComponents)errors.push(r.reversedComponents+' inward-facing shells. Enclosed cavities are unsupported.')
 if(r.components>1)warnings.push(r.components+' disconnected shells. Check placement and nesting.')
 if(![r.area,r.volume,...r.dimensions].every(Number.isFinite)){
  errors.push('Dimensions, area or volume exceed numeric range.')
  if(!Number.isFinite(r.area))r.area=0
  if(!Number.isFinite(r.volume))r.volume=0
  r.dimensions=r.dimensions.map(x=>Number.isFinite(x)?x:0)
 }
 for(let i=0;i<bad.length;i++)if(bad[i])badFaces.push(i)
 r.ok=!errors.length
 return r
}
globalThis.PrintAudit={check}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintAudit
})()
