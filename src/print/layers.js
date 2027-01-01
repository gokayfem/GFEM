// Horizontal preview in mm. Use the section just above z at coincident faces.
;(()=>{
'use strict'
function section({vertices,faces},z){
 if(!Array.isArray(vertices)||!Array.isArray(faces))throw Error('Expected a triangle mesh.')
 if(vertices.length>100000||faces.length>200000)throw RangeError('Layer mesh exceeds size limits.')
 const points=new Map(),edges=new Map()
 function intersection(a,b){
  // Always interpolate from the lower endpoint, even on reversed shared edges.
  const t=(z-a[2])/(b[2]-a[2])
  const x=a[0]+t*(b[0]-a[0]),y=a[1]+t*(b[1]-a[1])
  if(!Number.isFinite(x)||!Number.isFinite(y))throw RangeError('Layer coordinate overflow.')
  const key=x+','+y
  if(!points.has(key))points.set(key,{id:points.size,p:[x,y],adj:[]})
  return points.get(key)
 }
 for(const face of faces){
  if(!Array.isArray(face)||face.length!==3)throw Error('Expected triangle faces.')
  for(const i of face){
   const p=vertices[i]
   if(!Number.isInteger(i)||!p||p.length!==3||!Number.isFinite(p[0])||!Number.isFinite(p[1])||!Number.isFinite(p[2]))
    throw Error('Invalid triangle vertex.')
  }
  let first
  for(let i=0;i<3;i++){
   let a=vertices[face[i]],b=vertices[face[(i+1)%3]]
   if(a[2]>b[2])[a,b]=[b,a]
   if(a[2]>z||b[2]<=z)continue
   const next=intersection(a,b)
   if(!first){first=next;continue}
   if(first===next)break
   // Coincident pairs along a tangent edge have zero width.
   const key=first.id<next.id?[first.id,next.id].join():[next.id,first.id].join()
   if(!edges.delete(key))edges.set(key,[first,next])
   break
  }
 }
 const segments=[]
 for(const [a,b] of edges.values()){
  a.adj.push(b)
  b.adj.push(a)
  segments.push([a.p,b.p])
 }
 for(const v of points.values())if(v.adj.length&&v.adj.length!==2)return {segments,closed:false}
 const loops=[]
 segments.length=0
 for(const start of points.values()){
  if(start.used||!start.adj.length)continue
  const loop=[]
  let prev=null,v=start
  do{
   v.used=true
   const next=v.adj[0]===prev?v.adj[1]:v.adj[0]
   loop.push(v.p)
   segments.push([v.p,next.p])
   prev=v
   v=next
  }while(v!==start)
  loops.push(loop)
 }
 return {segments,loops,closed:true}
}

// Even-odd containment handles holes and islands without relying on face winding.
function netArea(loops){
 let area=0,budget=5000000
 for(const loop of loops){
  const [x,y]=loop[0]
  let twice=0,hole=false
  for(const other of loops){
   if((budget-=other.length)<0)throw RangeError('Layer containment work limit exceeded.')
   let a=other[other.length-1]
   for(const b of other){
    if(loop===other)twice+=(a[0]-x)*(b[1]-y)-(a[1]-y)*(b[0]-x)
    else if((a[1]>y)!==(b[1]>y)&&x-a[0]<(b[0]-a[0])*((y-a[1])/(b[1]-a[1])))hole=!hole
    a=b
   }
  }
  area+=(hole?-1:1)*Math.abs(twice)/2
 }
 if(!Number.isFinite(area))throw RangeError('Layer area overflow.')
 return area
}

function infill(segments,spacing,angle){
 const theta=(angle%180)*Math.PI/180
 const c=Math.abs(Math.cos(theta))<1e-15?0:Math.cos(theta),s=Math.sin(theta)
 const [x,y]=segments[0][0]
 const project=([u,v])=>[(u-x)*c+(v-y)*s,(v-y)*c-(u-x)*s]
 const restore=(u,v)=>[x+u*c-v*s,y+u*s+v*c]
 let low=Infinity,high=-Infinity
 for(const [p] of segments){
  const v=project(p)[1]
  low=Math.min(low,v)
  high=Math.max(high,v)
 }
 const count=Math.ceil((high-low)/spacing)
 if(!Number.isFinite(count)||count>10000)throw RangeError('Layer hatch row limit exceeded.')
 const rows=Array.from({length:count},()=>[])
 let budget=100000
 for(const [p,q] of segments){
  let a=project(p),b=project(q)
  if(a[1]>b[1])[a,b]=[b,a]
  // Start each row half a pitch from the projected boundary.
  const first=Math.max(0,Math.floor((a[1]-low)/spacing-.5))
  for(let i=first;i<count;i++){
   const v=low+(i+.5)*spacing
   if(v>=b[1])break
   if(v<a[1])continue
   if(--budget<0)throw RangeError('Layer hatch intersection limit exceeded.')
   rows[i].push(a[0]+(b[0]-a[0])*((v-a[1])/(b[1]-a[1])))
  }
 }
 const hatch=[]
 rows.forEach((row,i)=>{
  row.sort((a,b)=>a-b)
  const v=low+(i+.5)*spacing
  for(let j=1;j<row.length;j+=2){
   if(row[j]>row[j-1])hatch.push([restore(row[j-1],v),restore(row[j],v)])
  }
 })
 return hatch
}

function slice(mesh,z,{spacing=0,angle=0}={}){
 if(!Number.isFinite(z)||!Number.isFinite(angle)||!Number.isFinite(spacing)||spacing<0)
  throw Error('Expected finite layer height, angle and non-negative spacing.')
 const {segments,loops,closed}=section(mesh,z)
 const area=closed?netArea(loops):0
 const hatch=closed&&spacing&&segments.length?infill(segments,spacing,angle):[]
 return {segments,hatch,area,closed}
}
globalThis.PrintLayers={slice}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintLayers
})()
