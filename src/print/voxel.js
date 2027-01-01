// Convert x-fastest cell-centred SIMP densities to one closed shell in mm.
;(()=>{
'use strict'
function surface({nx,ny,nz,density},threshold=.5,cell=1){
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
 return {vertices,faces,name:'SIMP surface'}
}
globalThis.PrintVoxel={surface}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintVoxel
})()
