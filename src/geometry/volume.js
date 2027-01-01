// Approximate an oriented triangle shell by sampling the centers of Hex8 cells.
;(()=>{
'use strict'
const corners=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]]
const faces=[[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2],[0,3,2,1],[4,5,6,7]]
const names=['Xmin','Xmax','Ymin','Ymax','Zmin','Zmax']
const firstCenter=x=>Math.ceil(x-.5)
function interpolate(a,b,t){return a+t*(b-a)}

// Slice each triangle at z centers, then intersect each segment with X rays.
// Half-open ranges count shared edges once. Always interpolate from the lower
// endpoint so adjacent triangles compute the same intersection on a seam.
function scan(points,triangles,[,ny,nz]){
 const rays=Array.from({length:ny*nz},()=>[])
 let hits=0
 for(const triangle of triangles){
  const [a,b,c]=triangle.map(i=>points[i]).sort((p,q)=>p[2]-q[2])
  for(let k=firstCenter(a[2]);k<firstCenter(c[2]);k++){
   const z=k+.5
   const u=z<b[2]?a:b,v=z<b[2]?b:c
   const t=(z-a[2])/(c[2]-a[2]),s=(z-u[2])/(v[2]-u[2])
   let x0=interpolate(a[0],c[0],t),y0=interpolate(a[1],c[1],t)
   let x1=interpolate(u[0],v[0],s),y1=interpolate(u[1],v[1],s)
   if(y0>y1){
    [x0,x1,y0,y1]=[x1,x0,y1,y0]
   }
   for(let j=firstCenter(y0);j<firstCenter(y1);j++){
    if(++hits>1000000)throw Error('Too many surface crossings. Reduce divisions or simplify the mesh.')
    rays[k*ny+j].push(interpolate(x0,x1,(j+.5-y0)/(y1-y0)))
   }
  }
 }
 const cells=[]
 for(let k=0;k<nz;k++)for(let j=0;j<ny;j++){
  const row=rays[k*ny+j].sort((a,b)=>a-b)
  if(row.length%2)throw Error('Unpaired surface crossing. Check the closed mesh.')
  for(let r=0;r<row.length;r+=2){
   for(let i=firstCenter(row[r]);i<firstCenter(row[r+1]);i++){
    if(cells.length>=10000)throw Error('More than 10,000 Hex8 cells. Reduce divisions.')
    cells.push([i,j,k])
   }
  }
 }
 if(!cells.length)throw Error('No interior cell centers. Increase divisions or check the surface.')
 return cells
}
function build(mesh,divisions){
 if(!Number.isInteger(divisions)||divisions<4||divisions>48)throw Error('Use 4 to 48 whole divisions.')
 const {vertices,triangles}=mesh||{}
 if(vertices?.length>120000||triangles?.length>120000)throw Error('Use up to 120,000 vertices and triangles.')
 const audit=typeof module!=='undefined'?require('../print/audit'):globalThis.PrintAudit
 const report=audit.check({vertices,faces:triangles})
 if(!report.ok)throw Error('Expected a closed outward-facing surface. '+report.errors.join(' '))
 const intersections=typeof module!=='undefined'?require('../print/intersections'):globalThis.PrintIntersections
 const check=intersections.check({vertices,faces:triangles})
 if(!check.complete)throw Error(check.warning)
 if(check.pairs)throw Error('Resolve intersecting surfaces before volume meshing. Found '+check.pairs+' triangle pairs.')
 const min=[Infinity,Infinity,Infinity],size=report.dimensions
 for(const t of triangles)for(const i of t)for(let d=0;d<3;d++)min[d]=Math.min(min[d],vertices[i][d])
 const longest=Math.max(...size)
 const counts=size.map(x=>Math.max(1,Math.round(x/longest*divisions)))
 const axes=counts.map((n,d)=>Array.from({length:n+1},(_,i)=>min[d]+size[d]*(i/n)))
 for(const axis of axes)if(axis.some((x,i)=>!Number.isFinite(x)||Math.abs(x)>1e9||(i&&x<=axis[i-1])))
  throw Error('Use distinct grid coordinates within ±1e9 mm.')
 const points=vertices.map(p=>p.map((x,d)=>(x-min[d])/size[d]*counts[d]))
 const cells=scan(points,triangles,counts)
 const lo=counts.slice(),hi=[0,0,0]
 for(const cell of cells)for(let d=0;d<3;d++){
  lo[d]=Math.min(lo[d],cell[d])
  hi[d]=Math.max(hi[d],cell[d])
 }
 const nodes=[],elements=[],groups=Object.fromEntries(names.map(name=>[name,[]]))
 const ids=new Map()
 function index(i,j,k){
  const key=i+(counts[0]+1)*(j+(counts[1]+1)*k)
  if(!ids.has(key)){
   if(nodes.length>=12000)throw Error('More than 12,000 nodes. Reduce divisions.')
   ids.set(key,nodes.length)
   nodes.push([axes[0][i],axes[1][j],axes[2][k]])
  }
  return ids.get(key)
 }
 for(const cell of cells){
  const [i,j,k]=cell
  const h=corners.map(([x,y,z])=>index(i+x,j+y,k+z))
  elements.push({type:'Hex8',nodes:h})
  for(let f=0;f<6;f++){
   const d=Math.floor(f/2)
   if(cell[d]===(f%2?hi:lo)[d])groups[names[f]].push(faces[f].map(n=>h[n]))
  }
 }
 return {name:'Approximate voxel solid · Hex8',mode:'solid',type:'Hex8',nodes,elements,groups,
  notes:'Cell-center approximation with '+divisions+' divisions along the longest side. Check stepped boundaries, missing thin features and connectivity. Verify placeholder steel properties and assign supports and loads.',
  props:{E:210000,nu:.3,rho:7.85e-9},supports:[],loads:[]}
}
globalThis.GFEMVolume={build}
if(typeof module!=='undefined')module.exports=globalThis.GFEMVolume
})()
