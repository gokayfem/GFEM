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
function crosses(a,b,x,y){
 return (a[1]>y)!==(b[1]>y)&&x-a[0]<(b[0]-a[0])*((y-a[1])/(b[1]-a[1]))
}
function netArea(loops){
 let area=0,budget=5000000
 if(!loops.length)return area
 let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity
 const boxes=loops.map(loop=>{
  const box={loop,x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity,rows:null}
  for(const [x,y] of loop){
   if(x<box.x0)box.x0=x
   if(x>box.x1)box.x1=x
   if(y<box.y0)box.y0=y
   if(y>box.y1)box.y1=y
  }
  left=Math.min(left,box.x0);right=Math.max(right,box.x1)
  bottom=Math.min(bottom,box.y0);top=Math.max(top,box.y1)
  return box
 })
 // Bucket loop bounds on a uniform grid. Loops spanning many cells are always candidates.
 const n=Math.max(1,Math.min(128,Math.ceil(Math.sqrt(loops.length))))
 const cell=(v,low,high)=>high>low?Math.max(0,Math.min(n-1,Math.floor((v-low)/(high-low)*n)))||0:0
 const grid=Array.from({length:n*n},()=>[]),wide=[]
 for(const box of boxes){
  const i0=cell(box.x0,left,right),i1=cell(box.x1,left,right)
  const j0=cell(box.y0,bottom,top),j1=cell(box.y1,bottom,top)
  if((i1-i0+1)*(j1-j0+1)>16){wide.push(box);continue}
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)grid[j*n+i].push(box)
 }
 const spend=work=>{if((budget-=work)<0)throw RangeError('Layer containment work limit exceeded.')}
 function inside(box,x,y){
  const {loop,y0,y1}=box
  let odd=false
  if(loop.length<=64){
   spend(loop.length)
   let a=loop[loop.length-1]
   for(const b of loop){
    if(crosses(a,b,x,y))odd=!odd
    a=b
   }
   return odd
  }
  // Long outlines around many holes are queried repeatedly, so index their edges by row.
  const count=Math.min(256,Math.ceil(loop.length/4))
  const row=v=>Math.max(0,Math.min(count-1,Math.floor((v-y0)/(y1-y0)*count)))||0
  if(!box.rows){
   box.rows=Array.from({length:count},()=>[])
   let a=loop[loop.length-1]
   for(let k=0;k<loop.length;k++){
    const b=loop[k]
    if(a[1]!==b[1]){
     const first=row(Math.min(a[1],b[1])),last=row(Math.max(a[1],b[1]))
     spend(last-first+1)
     for(let r=first;r<=last;r++)box.rows[r].push(k)
    }
    a=b
   }
  }
  const edges=box.rows[row(y)]
  spend(edges.length+1)
  for(const k of edges)if(crosses(loop[k?k-1:loop.length-1],loop[k],x,y))odd=!odd
  return odd
 }
 for(const {loop} of boxes){
  const [x,y]=loop[0]
  let twice=0,hole=false,a=loop[loop.length-1]
  for(const b of loop){
   twice+=(a[0]-x)*(b[1]-y)-(a[1]-y)*(b[0]-x)
   a=b
  }
  for(const list of [wide,grid[cell(y,bottom,top)*n+cell(x,left,right)]]){
   spend(list.length)
   for(const box of list){
    if(box.loop===loop||x<box.x0||x>box.x1||y<box.y0||y>=box.y1)continue
    if(inside(box,x,y))hole=!hole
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
