// Convert the solved density to a network of curves in millimetres. The
// analysis grid and the finer grid used to trace the outline are independent.
;(()=>{
'use strict'
const node=typeof module!=='undefined'&&module.exports
const {inside}=node?require('./web-design'):globalThis.WebDesign
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])

// Two-pass thinning. Endpoints and pads survive; remove a boundary pixel
// only when its occupied neighbours still form a single connected arc.
function thin(a,locked,w){
 const offsets=[-w,1-w,1,w+1,w,w-1,-1,-w-1]
 let changed
 do{
  changed=false
  for(const pass of [0,1]){
   const drop=[]
   for(let i=w;i<a.length-w;i++)if(a[i]&&!locked[i]){
    let count=0,rises=0,last=a[i-w-1]
    for(const d of offsets){
     const v=a[i+d]
     count+=v
     if(v&&!last)rises++
     last=v
    }
    if(count<2||count>6||rises!==1)continue
    const n=a[i-w],s=a[i+w],e=a[i+1],l=a[i-1]
    if(pass?(n&&l&&(s||e)):(s&&e&&(n||l)))continue
    drop.push(i)
   }
   if(drop.length)changed=true
   for(const i of drop)a[i]=0
  }
 }while(changed)
}
function paths(g,rho,threshold){
 const scale=4,w=g.nx*scale+2,h=g.ny*scale+2,dx=g.dx/scale,dy=g.dy/scale
 const a=new Uint8Array(w*h),locked=a.slice(),depth=new Float64Array(w*h)
 const at=(x,y)=>rho[Math.min(g.nx-1,Math.max(0,x))+g.nx*Math.min(g.ny-1,Math.max(0,y))]
 const pads=Object.values(g.pads)
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=x+y*w,u=(x-.5)/scale-.5,v=(y-.5)/scale-.5
  const j=Math.floor(u),k=Math.floor(v),s=u-j,t=v-k
  const value=(1-t)*((1-s)*at(j,k)+s*at(j+1,k))+t*((1-s)*at(j,k+1)+s*at(j+1,k+1))
  const px=(x-.5)*dx,py=(y-.5)*dy
  if(g.voids.some(q=>inside(q,px,py)))continue
  if(pads.some(q=>inside(q,px,py)))locked[i]=1
  if(locked[i]||value>=threshold){
   a[i]=1
   depth[i]=Infinity
  }
 }
 // Two chamfer passes estimate the radius of the material at each station.
 for(const sign of [1,-1]){
  const diagonal=Math.hypot(dx,dy)
  for(let k=w;k<a.length-w;k++){
   const i=sign===1?k:a.length-1-k,j=i-sign*w
   if(a[i])depth[i]=Math.min(depth[i],depth[i-sign]+dx,depth[j]+dy,depth[j-1]+diagonal,depth[j+1]+diagonal)
  }
 }
 thin(a,locked,w)
 const graph=new Map(),feet=new Set()
 for(let i=0;i<a.length;i++)if(a[i]&&!locked[i]){
  const links=new Set()
  for(const u of [-1,0,1])for(const v of [-w,0,w]){
   const j=i+u+v
   if(!a[j]||i===j)continue
   if(locked[j])feet.add(i)
   else if(!u||!v||(!a[i+u]&&!a[i+v]))links.add(j)
  }
  graph.set(i,links)
 }
 // Peel unattached branches until both ends of every remaining chain
 // terminate at an interface, a junction or another part of a closed loop.
 const pending=[...graph.keys()]
 while(pending.length){
  const i=pending.pop(),links=graph.get(i)
  if(!links||links.size>1||feet.has(i))continue
  for(const j of links){graph.get(j).delete(i);pending.push(j)}
  graph.delete(i)
 }
 const joints=new Set([...graph].filter(([i,q])=>q.size!==2||feet.has(i)).map(([i])=>i))
 const point=i=>[(i%w-.5)*dx,(Math.floor(i/w)-.5)*dy,Math.max(0,depth[i]-.5*Math.min(dx,dy))]
 const result=[]
 for(const start of joints)for(const next of graph.get(start)){
  let i=start,j=next
  const chain=[point(i)]
  while(true){
   graph.get(i).delete(j)
   graph.get(j).delete(i)
   chain.push(point(j))
   if(joints.has(j))break
   i=j
   j=graph.get(i).values().next().value
  }
  // Ignore pixel-scale branches along the face of a protected pad.
  if(feet.has(start)&&feet.has(j)&&chain.length<5)continue
  result.push(chain)
 }
 return result
}

// Least-squares quadratic centreline in chord-length coordinates. Split at
// the largest deviation for a path that cannot be captured by a single arc.
function fit(path,width,depth=0){
 const a=path[0],b=path.at(-1),s=[0]
 for(let i=1;i<path.length;i++)s.push(s.at(-1)+distance(path[i-1],path[i]))
 const length=s.at(-1),t=s.map(x=>x/length),control=[0,0],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2]
 let sum=0
 for(let i=1;i<t.length-1;i++){
  const v=t[i],u=1-v,w=2*u*v
  sum+=w*w
  for(let j=0;j<2;j++)control[j]+=w*(path[i][j]-u*u*a[j]-v*v*b[j])
 }
 for(let j=0;j<2;j++)control[j]=sum?control[j]/sum:mid[j]
 const curved=distance(control,mid)>Math.max(.32*width,.06*length)
 const sample=v=>[0,1].map(j=>(1-v)**2*a[j]+2*v*(1-v)*(curved?control:mid)[j]+v*v*b[j])
 let split=0,error=.6*width
 for(let i=2;i<t.length-2;i++){
  const d=distance(sample(t[i]),path[i])
  if(d>error){split=i;error=d}
 }
 if(split&&depth<5)return [...fit(path.slice(0,split+1),width,depth+1),...fit(path.slice(split),width,depth+1)]
 // Width comes from the interior of the path. Ignore the large radii inside
 // a junction, taper between halves and flare gently into both connections.
 const median=q=>q.sort((a,b)=>a-b)[Math.floor(q.length/2)]
 const radius=(lo,hi)=>median(path.filter((_,i)=>t[i]>=lo&&t[i]<=hi).map(p=>p[2]))
 const r=radius(0,1),r0=radius(.2,.5)??r,r1=radius(.5,.8)??r
 const steps=curved?Math.min(36,Math.max(6,Math.ceil(length/2))):4
 return [Array.from({length:steps+1},(_,i)=>{
  const v=i/steps
  return [...sample(v),r0*(1-v)+r1*v]
 })]
}
function trace(g,density,threshold){
 const edges=paths(g,density,threshold)
 return edges.flatMap(path=>fit(path,g.minimum))
}
globalThis.WebRibs={trace}
if(node)module.exports=globalThis.WebRibs
})()
