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
 const boxes=[],low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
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
   low[k]=Math.min(low[k],lo[k])
   high[k]=Math.max(high[k],hi[k])
  }
  boxes.push({index,ids,points,lo,hi,scale,normal:n.map(x=>x/length)})
 }
 // Sweep the longest dimension. Charge even rejected boxes against the
 // budget, since a dense slab can otherwise require quadratic work.
 const span=sub(high,low),x=span.indexOf(Math.max(...span)),y=(x+1)%3,z=(x+2)%3
 boxes.sort((a,b)=>a.lo[x]-b.lo[x])
 let budget=5000000
 for(let i=0;i<boxes.length;i++){
  const a=boxes[i]
  for(let j=i+1;j<boxes.length;j++){
   const b=boxes[j]
   if(b.lo[x]>a.hi[x])break
   if(--budget<0)return result('Intersection check incomplete. Work limit reached.')
   if(a.hi[y]<b.lo[y]||b.hi[y]<a.lo[y]||a.hi[z]<b.lo[z]||b.hi[z]<a.lo[z])continue
   budget-=20
   if(budget<0)return result('Intersection check incomplete. Work limit reached.')
   if(!intersects(a,b))continue
   pairs++
   bad.add(a.index)
   bad.add(b.index)
  }
 }
 return result()
}
globalThis.PrintIntersections={check}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintIntersections
})()
