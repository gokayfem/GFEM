// Approximate wall thickness in mm for closed, outward-oriented triangle meshes.
;(()=>{
'use strict'
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const maxRays=2048

// Partition a private index buffer. Limit depth even for clustered centroids.
function build(mesh,ids,centers,start,end,depth){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 for(let j=start;j<end;j++){
  for(const i of mesh.faces[ids[j]]){
   const p=mesh.vertices[i]
   for(let k=0;k<3;k++){
    lo[k]=Math.min(lo[k],p[k])
    hi[k]=Math.max(hi[k],p[k])
   }
  }
 }
 const node={lo,hi,start,end}
 if(end-start<=8||depth>=24)return node
 const span=sub(hi,lo),axis=span.indexOf(Math.max(...span))
 const split=(lo[axis]+hi[axis])/2
 let mid=start
 for(let j=start;j<end;j++){
  if(centers[3*ids[j]+axis]<split){
   const id=ids[j]
   ids[j]=ids[mid]
   ids[mid++]=id
  }
 }
 if(mid===start||mid===end)mid=Math.floor((start+end)/2)
 node.left=build(mesh,ids,centers,start,mid,depth+1)
 node.right=build(mesh,ids,centers,mid,end,depth+1)
 return node
}

function intersects(node,o,d,far,eps){
 let near=0
 for(let k=0;k<3;k++){
  const a=node.lo[k]-o[k]-eps,b=node.hi[k]-o[k]+eps
  if(d[k]===0){
   if(a>0||b<0)return false
  }else{
   const u=a/d[k],v=b/d[k]
   near=Math.max(near,Math.min(u,v))
   far=Math.min(far,Math.max(u,v))
   if(near>far)return false
  }
 }
 return true
}

// Möller–Trumbore, accepting only exits through outward-facing triangles.
function exitDistance(o,d,a,b,c,eps){
 const e=sub(b,a),f=sub(c,a),p=cross(d,f),det=dot(e,p)
 if(det>=-1e-12*Math.sqrt(dot(e,e)*dot(f,f)))return Infinity
 const t=sub(o,a),u=dot(t,p)/det
 if(u< -1e-10||u>1+1e-10)return Infinity
 const q=cross(t,e),v=dot(d,q)/det
 if(v< -1e-10||u+v>1+1e-10)return Infinity
 const distance=dot(f,q)/det
 return distance>eps?distance:Infinity
}

function check(mesh,minWall){
 if(!Number.isFinite(minWall)||minWall<0)throw Error('Expected a non-negative wall thickness in mm.')
 const {vertices,faces}=mesh
 const thin=[]
 let minimum=null,sampled=0,budget=1000000
 function result(reason=''){
  const warning='Approximate wall thickness from inward centroid rays. Measured '+sampled+' of '+faces.length+
   ' faces. Thin regions may be missed. Requires a closed, outward-oriented mesh.'+reason
  return {thin,minimum,sampled,warning}
 }
 if(!faces.length)return result(' Empty mesh.')
 if(faces.length>200000||vertices.length>100000)return result(' Mesh exceeds size limits.')
 const ids=new Uint32Array(faces.length),centers=new Float64Array(3*faces.length)
 for(let i=0;i<faces.length;i++){
  const face=faces[i]
  if(face.length!==3)throw Error('Expected triangle faces.')
  ids[i]=i
  for(const index of face){
   const p=vertices[index]
   if(!Number.isInteger(index)||!p||p.length!==3||!p.every(Number.isFinite))throw Error('Invalid triangle vertex.')
   for(let k=0;k<3;k++)centers[3*i+k]+=p[k]/3
  }
 }
 const root=build(mesh,ids,centers,0,ids.length,0)
 const eps=64*Number.EPSILON*Math.max(1,...root.hi,...root.lo.map(Math.abs))
 const count=Math.min(faces.length,maxRays)
 for(let j=0;j<count;j++){
  const i=Math.floor((j+0.5)*faces.length/count)
  const [a,b,c]=faces[i].map(k=>vertices[k])
  const n=cross(sub(c,a),sub(b,a)),length=Math.hypot(...n)
  if(!length)continue
  const d=n.map(x=>x/length),o=centers.subarray(3*i,3*i+3)
  let nearest=Infinity
  const stack=[root]
  while(stack.length){
   // Discard incomplete rays since their nearest exit is still unknown.
   if(--budget<0)return result(' Work limit reached.')
   const node=stack.pop()
   if(!intersects(node,o,d,nearest,eps))continue
   if(node.left){
    stack.push(node.left,node.right)
    continue
   }
   for(let k=node.start;k<node.end;k++){
    if(--budget<0)return result(' Work limit reached.')
    if(ids[k]===i)continue
    const f=faces[ids[k]]
    nearest=Math.min(nearest,exitDistance(o,d,vertices[f[0]],vertices[f[1]],vertices[f[2]],eps))
   }
  }
  if(!Number.isFinite(nearest))continue
  sampled++
  if(minimum===null||nearest<minimum)minimum=nearest
  if(nearest+eps<minWall)thin.push(i)
 }
 return result(count<faces.length?' Sample limit reached.':'')
}
globalThis.PrintThickness={check}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintThickness
})()
