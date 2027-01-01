// Conforming Hex8 pipe flange with four through-holes. Lengths are in mm.
;(()=>{
'use strict'
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const sides=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]]
const diff=(a,b)=>a.map((x,i)=>x-b[i])
const polar=(r,angle)=>[r*Math.cos(angle),r*Math.sin(angle)]
const orders=new Map()

// Cuthill-McKee traversals on the assembled node graph. Use the smallest
// maximum span, since the band solver uses a fixed width on every row.
function number(n,H,seeds){
 const adj=list(n,()=>new Set())
 for(const h of H)for(const a of h)for(const b of h)if(a!==b)adj[a].add(b)
 const neighbors=adj.map(s=>[...s].sort((a,b)=>adj[a].size-adj[b].size))
 let best,span=Infinity
 for(const seed of seeds){
  const queue=[seed],map=new Int32Array(n).fill(-1)
  map[seed]=0
  let width=0
  for(const a of queue){
   for(const b of neighbors[a]){
    if(map[b]<0)map[b]=queue.push(b)-1
    width=Math.max(width,map[b]-map[a])
   }
   if(width>=span)break
  }
  if(width<span){span=width;best=map}
 }
 // Try moving each vertex toward the middle of its neighbor index range.
 // Keep a pass only if it shortens the actual matrix bandwidth.
 const map=best.slice(),order=list(n,i=>i).sort((a,b)=>map[a]-map[b])
 for(let t=0;t<8;t++){
  const score=neighbors.map((row,i)=>{
   let a=map[i],b=a
   for(const j of row){a=Math.min(a,map[j]);b=Math.max(b,map[j])}
   return a+b
  })
  order.sort((a,b)=>score[a]-score[b])
  order.forEach((j,i)=>{map[j]=i})
  let width=0
  for(const h of H){
   const ids=h.map(i=>map[i])
   width=Math.max(width,Math.max(...ids)-Math.min(...ids))
  }
  if(width<span){span=width;best=map.slice()}
 }
 return best
}
function flangeMesh(p){
 if(![4,8,12].includes(p.n))throw Error('Select a supported flange mesh.')
 const {outer,bore,bolt,thick,length}=p.flange
 function range(v,min,max,label){
  if(!Number.isFinite(v)||v<min-1e-12*min||v>max+1e-12*max)
   throw Error(label+' must be between '+(+min.toPrecision(7))+' and '+(+max.toPrecision(7))+' mm.')
 }
 range(outer,10,1000,'Plate diameter')
 range(bore,.15*outer,.45*outer,'Bore diameter')
 range(bolt,.05*outer,.15*outer,'Bolt hole diameter')
 range(thick,.04*outer,.2*outer,'Plate thickness')
 range(length,thick+.08*outer,thick+.8*outer,'Total length')
 const k=1+p.n/4,N=8*k,step=2*Math.PI/N
 const R=outer/2,B=bore/2,T=.52*R
 const coords=[],H=[],groups=[],seeds=[]
 const stations=[0,thick/2,thick,...list(k+2,j=>thick+(length-thick)*(j+1)/(k+2))]
 function column(yz,hub=false){
  const first=coords.length
  for(let i=0;i<(hub?stations.length:3);i++)coords.push([stations[i],...yz])
  return first
 }
 // Each sector shares integer indices along its seams. No coordinate welding.
 const hub=list(N,j=>[B,(B+T)/2,T].map(r=>column(polar(r,step*(j-k/2)),true)))
 const grid=list(N,j=>{
  const row=[hub[j][2]]
  // Only solid sectors and their seams use the intermediate radial nodes.
  for(let t=1;t<=k;t++)if(t===k||j%k===0||j%(2*k)>=k)
   row[t]=column(polar(T+(R-T)*t/k,step*(j-k/2)))
  return row
 })
 function extrude(q,inner,outer,isCore=false,isHub=false){
  const stop=isHub?stations.length-1:2
  for(let x=isHub?2:0;x<stop;x++){
   H.push(list(8,i=>q[i%4]+x+(i>>2)))
   groups.push([inner,outer,-1,-1,x===0?3:-1,x+1!==stop||isCore?-1:isHub?1:4])
  }
 }
 function pipe(isHub){
  for(let j=0;j<N;j++){
   const a=hub[j],b=hub[(j+1)%N]
   for(let t=0;t<2;t++)
    extrude([a[t],a[t+1],b[t],b[t+1]],t===0?2:-1,t===1&&isHub?5:-1,!isHub,isHub)
  }
 }
 pipe(false)
 for(let j=0;j<N;j++){
  const a=grid[j],b=grid[(j+1)%N]
  if(j<2*k)seeds.push(a[k],hub[j][0]+stations.length-1,hub[j][2]+2)
  if(j%(2*k)<k)continue
  for(let t=0;t<k;t++)
   extrude([a[t],a[t+1],b[t],b[t+1]],-1,t+1===k?5:-1)
 }
 // Each perforated sector uses an O-grid. Traverse its perimeter in four
 // equal blocks and connect it to the circle by a graded intermediate ring.
 for(let hole=0;hole<4;hole++){
  const j=2*hole*k,angle=hole*Math.PI/2,center=polar(.76*R,angle)
  const rim=[
   ...list(k,t=>grid[j][t]),...list(k,t=>grid[j+t][k]),
   ...list(k,t=>grid[j+k][k-t]),...list(k,t=>grid[j+k-t][0])
  ]
  const spokes=rim.map((v,i)=>{
   const d=polar(bolt/2,angle-3*Math.PI/4+2*i*step)
   const pin=center.map((x,a)=>x+d[a])
   const mid=pin.map((x,a)=>x+.36*(coords[v][1+a]-x))
   return [column(pin),column(mid),v]
  })
  for(let i=0;i<rim.length;i++){
   const a=spokes[i],b=spokes[(i+1)%rim.length]
   if(!hole&&i%k===0)seeds.push(a[0])
   for(let t=0;t<2;t++)
    extrude([a[t],a[t+1],b[t],b[t+1]],t===0?0:-1,t===1&&i>=k&&i<2*k?5:-1)
  }
 }
 const split=H.length
 pipe(true)
 // Changing dimensions preserves connectivity and the order of node columns.
 if(!orders.has(k))orders.set(k,number(coords.length,H,seeds))
 const map=orders.get(k),X=[],Q=[]
 coords.forEach((v,i)=>{X[map[i]]=v})
 H.forEach((h,elem)=>{
  for(let i=0;i<8;i++)h[i]=map[h[i]]
  groups[elem].forEach((side,f)=>{
   if(side<0)return
   const nodes=sides[f].map(j=>h[j]),[a,b,c,d]=nodes.map(j=>X[j])
   const u=diff(c,a),v=diff(d,b)
   const areaVec=list(3,i=>.5*(u[(i+1)%3]*v[(i+2)%3]-u[(i+2)%3]*v[(i+1)%3]))
   Q.push({nodes,side,elem,areaVec,area:Math.hypot(...areaVec)})
  })
 })
 return {X,H,Q,split}
}
if(typeof module!=='undefined')module.exports={flangeMesh}
else globalThis.flangeMesh=flangeMesh
})()
