// Convert x-fastest cell-centred SIMP densities to one closed shell in mm.
;(()=>{
'use strict'
// Sample the retained density field inside the original design envelope.
// The cell centres are half a pitch from the six faces. Interpolate with
// cubic splines and clamp the outermost samples instead of padding with
// fictitious low-density material across the support and load pads.
function densitySkin(dims,rho,level,pitch){
 const sub=dims[0]>10?4:6
 const [nx,ny]=dims
 const shape=dims.map(n=>n*sub+2)
 const step=[1,shape[0],shape[0]*shape[1]],length=step[2]*shape[2]
 const values=new Float64Array(length)
 const axes=dims.map((n,axis)=>Array.from({length:shape[axis]},(_,j)=>{
  const u=(j-.5)/sub-.5,i=Math.floor(u),t=u-i,h=t*t,r=h*t
  const w=[-.5*t+h-.5*r,1-2.5*h+1.5*r,.5*t+2*h-1.5*r,-.5*h+.5*r]
  return w.map((weight,k)=>[Math.min(n-1,Math.max(0,i+k-1)),weight])
 }))
 for(let z=0;z<shape[2];z++)for(let y=0;y<shape[1];y++)for(let x=0;x<shape[0];x++){
  let v=0
  for(const [k,c] of axes[2][z])for(const [j,b] of axes[1][y]){
   const offset=nx*(j+ny*k)
   for(const [i,a] of axes[0][x])v+=a*b*c*rho[offset+i]
  }
  const wall=(Math.min(x,y,z,shape[0]-1-x,shape[1]-1-y,shape[2]-1-z)-.5)/sub
  values[x+step[1]*y+step[2]*z]=Math.min(wall,v-level+1e-9)
 }
 // Surface nets. One vertex per crossing cube at the centroid of the
 // edge intersections. Four adjacent cubes share a quad at each sign change.
 const vertices=[],faces=[],ids=new Int32Array(length).fill(-1)
 const offset=Array.from({length:8},(_,k)=>(k&1)+((k>>1)&1)*step[1]+(k>>2)*step[2])
 const quads=[]
 for(let z=0;z<shape[2]-1;z++)for(let y=0;y<shape[1]-1;y++)for(let x=0;x<shape[0]-1;x++){
  const p=x+y*step[1]+z*step[2],positive=values[p]>=0
  if(offset.every(o=>(values[p+o]>=0)===positive))continue
  const sum=[0,0,0]
  let hits=0
  for(let d=0;d<3;d++)for(let i=0;i<8;i++){
   if(i&(1<<d))continue
   const lo=p+offset[i],a=values[lo],b=values[lo+step[d]]
   if((a>=0)===(b>=0))continue
   for(let k=0;k<3;k++)sum[k]+=(i>>k)&1
   sum[d]+=a/(a-b);hits++
   if(i===0){
    const u=step[(d+1)%3],v=step[(d+2)%3]
    quads.push(positive?[p,p-u,p-u-v,p-v]:[p,p-v,p-u-v,p-u])
   }
  }
  ids[p]=vertices.length
  vertices.push([x,y,z].map((q,i)=>Math.max(0,Math.min(dims[i],(q-.5+sum[i]/hits)/sub))))
 }
 // Fair the quad net before choosing diagonals so no direction is favored.
 // Planar contact areas stay on the boundary of the design domain.
 const adjacent=vertices.map(()=>[])
 for(const quad of quads){
  const ring=quad.map(i=>ids[i])
  if(ring.some(i=>!(i>=0)))return null
  ring.forEach((v,i)=>adjacent[v].push(ring[(i+1)%4]))
 }
 const planar=vertices.map((p,i)=>p.map((x,d)=>
  (x===0||x===dims[d])&&adjacent[i].every(j=>vertices[j][d]===x)))
 for(let pass=0;pass<6;pass++){
  const next=vertices.map((p,i)=>p.map((x,d)=>{
   if(planar[i][d])return x
   const neighbors=adjacent[i]
   const mean=neighbors.reduce((s,j)=>s+vertices[j][d],0)/neighbors.length
   return .5*(x+mean)
  }))
  next.forEach((p,i)=>{vertices[i]=p})
 }
 for(const p of vertices)for(let k=0;k<3;k++)p[k]*=pitch
 function dist(a,b){
  const u=vertices[a],v=vertices[b]
  return (u[0]-v[0])**2+(u[1]-v[1])**2+(u[2]-v[2])**2
 }
 for(const quad of quads){
  const [a,b,c,d]=quad.map(i=>ids[i])
  if(dist(a,c)<=dist(b,d))faces.push([a,b,c],[a,c,d])
  else faces.push([a,b,d],[b,c,d])
 }
 return {vertices,faces,name:'SIMP surface'}
}

function surface({nx,ny,nz,density},threshold=.5,cell=1,smooth=false){
 if(![nx,ny,nz].every(n=>Number.isSafeInteger(n)&&n>0)||!density||density.length!==nx*ny*nz)
  throw RangeError('Voxel: expected a rectangular density grid')
 if(!Number.isFinite(threshold)||threshold<0||threshold>1||!Number.isFinite(cell)||cell<=0)
  throw RangeError('Voxel: expected threshold in [0,1] and positive cell pitch')

 // Pad all six sides with air so that boundary cells also have a closed skin.
 const row=nx+2,plane=row*(ny+2),mask=new Uint8Array(plane*(nz+2))
 let k=0
 for(let z=1;z<=nz;z++)for(let y=1;y<=ny;y++)for(let x=1;x<=nx;x++){
  const value=density[k++]
  if(!Number.isFinite(value)||value<0||value>1)throw RangeError('Voxel: invalid density')
  mask[x+y*row+z*plane]=value>=threshold?1:0
 }

 // Retain the largest face-connected region (first in scan order on ties).
 function flood(seed,from,to){
  const queue=[seed]
  mask[seed]=to
  for(let i=0;i<queue.length;i++){
   const p=queue[i]
   for(const step of [1,row,plane]){
    const span=step===1?row:step===row?ny+2:nz+2
    const coord=Math.floor(p/step)%span
    if(coord>0&&mask[p-step]===from){mask[p-step]=to;queue.push(p-step)}
    if(coord+1<span&&mask[p+step]===from){mask[p+step]=to;queue.push(p+step)}
   }
  }
  return queue
 }
 let largest=[]
 for(let i=0;i<mask.length;i++)if(mask[i]===1){
  const region=flood(i,1,0)
  if(region.length>largest.length)largest=region
 }
 if(!largest.length)throw RangeError('Voxel: no material at this threshold')
 for(const p of largest)mask[p]=1
 // Only exterior air is empty. Fill sealed voids to avoid inward shells.
 flood(0,0,2)

 const vertices=[],faces=[],edges=new Map()
 const point=p=>[p%row,Math.floor(p/row)%(ny+2),Math.floor(p/plane)]
 // March the binary mask at its midpoint, so exact density ties never
 // generate crossings on lattice nodes. Share every inside-to-air edge.
 function vertex(a,b){
  const key=a+','+b
  if(!edges.has(key)){
   const q=point(b)
   edges.set(key,vertices.length)
   vertices.push(point(a).map((t,i)=>(t+q[i]-1)*.5*cell))
  }
  return edges.get(key)
 }
 function cut(tet){
  const inside=[],air=[]
  for(const p of tet)(mask[p]===2?air:inside).push(p)
  if(!inside.length||!air.length)return
  const [a,b,c]=inside,[u,v,w]=air
  const p=vertex(a,u)
  const start=point(a),[dx,dy,dz]=point(u).map((x,i)=>x-start[i])
  function triangle(q,r){
   const [x,y,z]=vertices[q].map((t,i)=>t-vertices[p][i])
   const [l,m,n]=vertices[r].map((t,i)=>t-vertices[p][i])
   const outward=(y*n-z*m)*dx+(z*l-x*n)*dy+(x*m-y*l)*dz
   faces.push(outward>0?[p,q,r]:[p,r,q])
  }
  if(inside.length===1)triangle(vertex(a,v),vertex(a,w))
  else if(air.length===1)triangle(vertex(b,u),vertex(c,u))
  else{
   const opposite=vertex(b,v)
   triangle(vertex(a,v),opposite)
   triangle(opposite,vertex(b,u))
  }
 }
 // Six tetrahedra around the same body diagonal in each cube. Adjacent
 // cubes always agree on the shared face diagonal, including checkerboards.
 const steps=[1,row,plane]
 for(let z=0;z<=nz;z++)for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
  const low=x+y*row+z*plane,high=low+1+row+plane
  for(const first of steps)for(const last of steps)if(first!==last)
   cut([low,low+first,high-last,high])
 }
 const raw={vertices,faces,name:'SIMP surface'}
 if(!smooth)return raw
 // The fine surface is a reconstruction, not a higher-resolution solve.
 // Only accept it if the topology and intersection audits still pass.
 if(nx*ny*nz<=1600&&threshold>0&&threshold<1){
  const rho=[]
  for(let z=1;z<=nz;z++)for(let y=1;y<=ny;y++)for(let x=1;x<=nx;x++){
   const state=mask[x+y*row+z*plane],value=density[rho.length]
   rho.push(!state?1:state===2&&value>=threshold?0:value)
  }
  const mesh=densitySkin([nx,ny,nz],rho,threshold,cell)
  const audit=typeof module==='undefined'?globalThis.PrintAudit:require('./audit')
  const intersections=typeof module==='undefined'?globalThis.PrintIntersections:require('./intersections')
  if(mesh&&mesh.vertices.length-mesh.faces.length/2===vertices.length-faces.length/2){
   const report=audit.check(mesh)
   if(report.ok&&report.components===1){
    const contacts=intersections.check(mesh)
    if(contacts.complete&&!contacts.pairs)return {...mesh,reconstructed:true}
   }
  }
 }
 return {...raw,reconstructed:false}
}
globalThis.PrintVoxel={surface}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintVoxel
})()
