// Body-fitted, conforming Hex8 mesh for a forged connecting link. All dimensions in mm.
;(()=>{
'use strict'
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const sub=(a,b)=>a.map((v,i)=>v-b[i]), add=(a,b)=>a.map((v,i)=>v+b[i])
const mul=(v,s)=>v.map(x=>x*s)
const norm=v=>Math.hypot(...v)
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const sum=vs=>vs.reduce(add,[0,0,0])
const wrench=(X,f)=>[sum(f),sum(X.map((x,i)=>cross(x,f[i])))]
const check=(ok,why)=>{if(!ok)throw Error(why)}
const faces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]]
const d1=24*Math.SQRT1_2,d2=17*Math.SQRT1_2, lo=24+d1

// Find a short band before generating cells, by ordering vertical node columns
// in a breadth-first traversal from candidate seeds at the far end of each eye.
function orderPoints(points,quads,seeds){
 const adj=points.map(()=>new Set())
 for(let h of quads)for(let i of h)for(let j of h)if(i!==j)adj[i].add(j)
 const neighbors=adj.map(s=>[...s].sort((i,j)=>adj[i].size-adj[j].size))
 let best=Infinity,result
 for(let seed of seeds){
  const map=[],queue=[seed];map[seed]=0
  for(let i of queue)for(let j of neighbors[i])if(map[j]===undefined){
   map[j]=queue.length;queue.push(j)
  }
  let band=0
  for(let h of quads){
   let group=h.map(i=>map[i])
   band=Math.max(band,Math.max(...group)-Math.min(...group))
  }
  if(band<best){best=band;result=map}
 }
 return result
}
function linkMesh(n,geo={spacing:79,large:20,small:14,thickness:16}){
 const {spacing,large,small,thickness}=geo
 const ok=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b
 check(ok(spacing,65,200)&&ok(large,10,24)&&ok(small,6,17)&&ok(thickness,8,32),'Link dimensions in mm: centers 65–200, large bore 10–24, small bore 6–17, thickness 8–32.')
 check(large>=small,'Large bore must be at least as wide as small bore.')
 const mid=(41+spacing)/2,hi=24+spacing-d2
 check([4,8,12].includes(n),'Select a supported link mesh.')
 const points=[],quads=[],group=[],seeds=[]
 const point=(x,y,z)=>points.push([x,y,z])-1
 const N=4*n,step=2*Math.PI/N
 // Each eye is an annulus cut by a chord at ±45° facing the neck.
 // Two concentric rings form the annular boss and sloped shoulder.
 function eye(side,cx,R,bore,boss,shoulder,height){
  let sign=1-side*2
  const rays=list(N,i=>{
   const c=Math.cos(i*step),s=Math.sin(i*step)
   const edge=c>Math.SQRT1_2 ? R*Math.SQRT1_2/c:R
   return [bore,boss,shoulder,(shoulder+edge)/2,edge].map((r,j)=>
      point(cx+sign*r*c,sign*r*s,j<2?height:5))
  })
  for(let i=0;i<N;i++){
   const a=rays[i],b=rays[(i+1)%N],angle=step*(i+.5)
   if(i===N/2||i===N/2+n/2)seeds.push(a[0],a[2],a[4])
   for(let k=0;k<4;k++){
    quads.push([a[k],a[k+1],b[k],b[k+1]])
    const outside=k===3&&Math.cos(angle)<Math.SQRT1_2
    group.push([k===0?side:-1,outside?(sign*Math.sin(angle)<0?2:3):-1,-1,-1])
   }
  }
  return list(n+1,j=>rays[(N+sign*(j-n/2))%N][4])
 }
 const left=eye(0,24,24,large/2,13.3,14.6,8)
 const right=eye(1,24+spacing,17,small/2,9.4,10.5,7)
 let prev=left
 // Cubic flares meet the two circles tangentially. An inset web thins
 // towards the middle; outer rails remain 10 mm thick.
 const flare=(h,x)=>(h-7)*Math.max(0,1-x/(3*(h-7)))**3
 for(let i=1;i<=2*n;i++){
  const x=i===n?mid:i<n?lo+(mid-lo)*i/n:mid+(hi-mid)*(i-n)/n
  const width=7+flare(d1,x-lo)+flare(d2,hi-x)
  const cut=1.45*Math.min(1,(x-lo)/9,(hi-x)/9)
  const row=i===2*n?right:list(n+1,j=>{
   const r=Math.tan(step*(j-n/2))
   const depth=cut*Math.max(0,Math.min(1,(.65-Math.abs(r))/.25))
   return point(x,width*r,5-depth)
  })
  for(let j=0;j<n;j++){
   quads.push([prev[j],row[j],prev[j+1],row[j+1]])
   group.push([-1,-1,j===0?2:-1,j===n-1?3:-1])
  }
  prev=row
 }
 const map=orderPoints(points,quads,seeds),X=[],H=[],Q=[]
 points.forEach(([x,y,z],i)=>{for(let l=0;l<3;l++)X[3*map[i]+l]=[x,y,(l-1)*z*thickness/16]})
 // Put all cells of the second material after those of the first.
 for(let side of [0,1])quads.forEach((a,t)=>{
  if(+(points[a[0]][0]>=mid)!==side)return
  for(let l=0;l<2;l++){
   const h=list(8,j=>3*map[a[j%4]]+l+(j>>2))
   const elem=H.push(h)-1
   ;[...group[t],l===0?4:-1,l===1?5:-1].forEach((g,k)=>{
    if(g<0)return
    const nodes=faces[k].map(j=>h[j]),[a,b,c,d]=nodes.map(v=>X[v])
    const areaVec=mul(cross(sub(c,a),sub(d,b)),.5)
    Q.push({nodes,side:g,elem,areaVec,area:norm(areaVec)})
   })
  }
 })
 return {X,H,Q}
}


if(typeof module!=='undefined')module.exports={linkMesh}
else globalThis.linkMesh=linkMesh
})()
