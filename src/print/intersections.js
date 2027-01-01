// Surface contacts between indexed triangles in mm. Run alongside PrintAudit.
;(()=>{
'use strict'
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const triple=a=>Array.isArray(a)&&a.length===3
const tolerance=64*Number.EPSILON

// Separating axes for a segment and triangle. Include in-plane edge normals
// so that parallel edges and coplanar containment need no special projection.
function hits(p,q,t){
 const [a,b,c]=t.points
 const u=sub(b,a),v=sub(c,a),s=sub(p,a),r=sub(q,a),d=sub(q,p)
 const eps=tolerance*Math.max(t.scale,Math.hypot(...d))
 function separates(axis){
  const x=dot(u,axis),y=dot(v,axis),m=dot(s,axis),n=dot(r,axis)
  const slack=eps*Math.hypot(...axis)
  return Math.min(m,n)>Math.max(0,x,y)+slack||Math.max(m,n)<Math.min(0,x,y)-slack
 }
 if(separates(t.normal)||separates(cross(t.normal,d)))return false
 for(const edge of [u,v,sub(c,b)]){
  if(separates(cross(d,edge))||separates(cross(t.normal,edge)))return false
 }
 return true
}

function intersects(a,b){
 const shared=a.ids.filter(i=>b.ids.includes(i))
 if(shared.length===3)return true
 if(shared.length===2){
  // Only coplanar faces on the same side overlap beyond their common edge.
  const [p,q]=shared.map(i=>a.points[a.ids.indexOf(i)])
  const edge=sub(q,p)
  const other=t=>sub(t.points[t.ids.findIndex(i=>!shared.includes(i))],p)
  const u=other(a),v=other(b)
  return Math.abs(dot(a.normal,v))<=tolerance*b.scale&&dot(cross(edge,u),cross(edge,v))>0
 }
 // A contact extending beyond a common vertex must reach an opposite edge.
 for(const t of [a,b]){
  for(let i=0;i<3;i++){
   const j=(i+1)%3
   if(shared.length&&(t.ids[i]===shared[0]||t.ids[j]===shared[0]))continue
   if(hits(t.points[i],t.points[j],t===a?b:a))return true
  }
 }
 return false
}

function check(mesh){
 const {vertices,faces}=mesh||{}
 const bad=new Set()
 let pairs=0
 function result(warning=''){
  return {pairs,badFaces:Array.from(bad).sort((a,b)=>a-b),complete:!warning,warning}
 }
 if(!Array.isArray(vertices)||!Array.isArray(faces)||!faces.length)return result('No triangles to check.')
 if(faces.length>200000||vertices.length>100000)return result('Intersection check exceeds mesh size limits.')
 const boxes=[]
 for(let index=0;index<faces.length;index++){
  const ids=faces[index],points=[]
  if(!triple(ids))return result('Invalid triangle.')
  for(const id of ids){
   const p=vertices[id]
   if(!Number.isInteger(id)||!triple(p)||![p[0],p[1],p[2]].every(Number.isFinite))
    return result('Invalid triangle vertex.')
   points.push(p)
  }
  const [a,b,c]=points,u=sub(b,a),v=sub(c,a),n=cross(u,v)
  const scale=Math.max(Math.hypot(...u),Math.hypot(...v),Math.hypot(...sub(c,b)))
  const length=Math.hypot(...n)
  if(!(length>tolerance*scale*scale)||scale>1e70||scale<1e-70)
   return result('Degenerate triangle or unsafe numeric range.')
  const lo=[],hi=[]
  for(let k=0;k<3;k++){
   lo[k]=Math.min(a[k],b[k],c[k])
   hi[k]=Math.max(a[k],b[k],c[k])
  }
  boxes.push({index,ids,points,lo,hi,scale,normal:n.map(x=>x/length)})
 }
 // Bound dense slabs by splitting along each subtree's longest axis.
 // A pair visits exactly one leaf pair. Touching boxes must still be tested.
 function tree(items){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  for(const item of items)for(let k=0;k<3;k++){
   lo[k]=Math.min(lo[k],item.lo[k])
   hi[k]=Math.max(hi[k],item.hi[k])
  }
  const count=items.length
  if(count<=8)return {lo,hi,count,items}
  const span=sub(hi,lo),k=span.indexOf(Math.max(...span)),mid=count>>1
  items.sort((a,b)=>(a.lo[k]+a.hi[k])-(b.lo[k]+b.hi[k]))
  return {lo,hi,count,left:tree(items.slice(0,mid)),right:tree(items.slice(mid))}
 }
 function overlaps(a,b){
  for(let k=0;k<3;k++)if(a.hi[k]<b.lo[k]||b.hi[k]<a.lo[k])return false
  return true
 }
 // Linear allowance for ordinary meshes, hard cap for pathological overlaps.
 let budget=Math.min(32000000,Math.max(5000000,boxes.length*450))
 function visit(a,b){
  if(--budget<0)return false
  if(a!==b&&!overlaps(a,b))return true
  if(a===b&&!a.items)return visit(a.left,a.left)&&visit(a.left,a.right)&&visit(a.right,a.right)
  if(!a.items&&a.count>=b.count)return visit(a.left,b)&&visit(a.right,b)
  if(!b.items)return visit(a,b.left)&&visit(a,b.right)
  for(let i=0;i<a.count;i++)for(let j=a===b?i+1:0;j<b.count;j++){
   const first=a.items[i],second=b.items[j]
   if(--budget<0)return false
   if(!overlaps(first,second))continue
   budget-=20
   if(budget<0)return false
   if(!intersects(first,second))continue
   pairs++
   bad.add(first.index)
   bad.add(second.index)
  }
  return true
 }
 const root=tree(boxes)
 if(!visit(root,root))return result('Intersection check incomplete. Work limit reached.')
 return result()
}
globalThis.PrintIntersections={check}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintIntersections
})()
