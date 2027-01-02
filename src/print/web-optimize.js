// Constant-depth SIMP with one design variable per XY column of Hex8 cells.
// GFEM's sparse Cholesky factor is reused for every load case in an iteration.
;(()=>{
'use strict'
const node=typeof module!=='undefined'&&module.exports
const design=node?require('./web-design'):globalThis.WebDesign
const zeros=n=>new Float64Array(n)
function analyzer(g){
 const {nx,ny,n,mask,layers,dx,dy,thickness,E,nu,fixed,seats,cases}=g
 const rt=node?require('../models/model').getGFEM():getGFEM()
 const lib=node?require('../mechanics/elements'):ElementLibrary
 const sparse=node?require('../solver/sparse'):makeSparse
 const row=nx+1,plane=row*(ny+1),nz=layers+1
 const corners=[0,1,1+row,row,plane,plane+1,plane+1+row,plane+row]
 const nodes=corners.map(i=>[i%row*dx,Math.floor(i%plane/row)*dy,Math.floor(i/plane)*thickness/layers])
 const {k}=lib.prepare({nodes,elements:[{type:'Hex8',nodes:[0,1,2,3,4,5,6,7]}],
  props:{E,nu},supports:[],loads:[]},rt).cells[0].local
 const base=i=>i+Math.floor(i/nx)
 function padNodes(key){
  const ids=new Set()
  for(const i of seats.get(key))for(let z=0;z<layers;z++)for(const c of corners)ids.add(base(i)+z*plane+c)
  return ids
 }
 const clamp=new Set(fixed.flatMap(key=>[...padNodes(key)]))
 const index=new Int32Array(plane*nz).fill(-1),blocks=[],columns=[]
 let size=0
 for(let i=0;i<n;i++)if(mask[i])for(let z=0;z<layers;z++){
  const ids=[]
  for(const c of corners){
   const p=base(i)+z*plane+c
   if(clamp.has(p)){ids.push(-1,-1,-1);continue}
   if(index[p]===-1){index[p]=size;size+=3}
   ids.push(index[p],index[p]+1,index[p]+2)
  }
  blocks.push(ids)
  columns.push(i)
 }
 if(!size)throw Error('Web design · All nodes are fixed.')
 const {ptr,col,perm,L,add}=sparse(size,blocks.map(b=>b.filter(i=>i>=0)))
 const loads=cases.map(({forces,weight=1})=>{
  const rhs=zeros(size)
  for(const [key,vector] of Object.entries(forces)){
   const ids=[...padNodes(key)].filter(p=>!clamp.has(p))
   if(!ids.length)throw Error('Web design · Load pad '+key+' is clamped.')
   for(const p of ids)for(let a=0;a<3;a++)rhs[perm[index[p]+a]]+=vector[a]/ids.length
  }
  if(!rhs.some(v=>v))throw Error('Web design · Forces cancel on the selected nodes.')
  return {weight,rhs}
 })
 const floor=1e-4,modulus=r=>floor+(1-floor)*r*r*r
 const work=zeros(size),v=zeros(24)
 return rho=>{
  L.fill(0)
  for(let b=0;b<blocks.length;b++){
   const ids=blocks[b],scale=modulus(rho[columns[b]])
   for(let i=0;i<24;i++)if(ids[i]>=0)
    for(let j=0;j<=i;j++)if(ids[j]>=0)add(ids[i],ids[j],scale*k[24*i+j])
  }
  rt.call('gfem_sparse_factor',ptr,col,L,work)
  let compliance=0
  const benefit=zeros(n),results=[]
  for(const {weight,rhs} of loads){
   const u=rhs.slice()
   rt.call('gfem_sparse_solve',ptr,col,L,u)
   let external=0,internal=0,peak=0
   for(let i=0;i<size;i++)external+=rhs[i]*u[i]
   for(let b=0;b<blocks.length;b++){
    const i=columns[b],ids=blocks[b]
    for(let j=0;j<24;j++)v[j]=ids[j]<0?0:u[perm[ids[j]]]
    let energy=0
    for(let j=0;j<24;j++){
     let f=0
     for(let h=0;h<24;h++)f+=k[j*24+h]*v[h]
     energy+=v[j]*f
    }
    if(rho[i]>=.5)for(let j=0;j<24;j+=3)peak=Math.max(peak,Math.hypot(v[j],v[j+1],v[j+2]))
    internal+=modulus(rho[i])*energy
    benefit[i]+=weight*3*(1-floor)*rho[i]**2*Math.max(0,energy)
   }
   if(!(external>0&&Math.abs(internal-external)<1e-6*external))
    throw Error('Web design · Check the restraints and grid. Internal and external work disagree.')
   compliance+=weight*external
   results.push({compliance:external,peakDisplacement:peak})
  }
  return {compliance,benefit,results}
 }
}
function optimize(input,progress){
 const g=design.prepare(input),{n,mask,fraction,iterations,flips}=g
 const solve=analyzer(g),history=[],pairs=[]
 const free=[]
 for(let i=0;i<n;i++)if(mask[i]===1){
  free.push(i)
  for(const j of design.adjacent(g,i))if(j>i&&mask[j]===1)pairs.push(i,j)
 }
 const passes=Math.min(10,Math.max(1,Math.round((g.minimum/g.cell)**2/3)))
 // Equal and opposite face fluxes conserve the volume of free cells. The
 // adjoint applies the same symmetric operator, then projects mirror groups.
 function filter(input){
  let a=input.slice(),b=zeros(n)
  for(let step=0;step<passes;step++){
   b.set(a)
   for(let k=0;k<pairs.length;k+=2){
    const i=pairs[k],j=pairs[k+1],delta=(a[j]-a[i])/6
    b[i]+=delta
    b[j]-=delta
   }
   ;[a,b]=[b,a]
  }
  return a
 }
 const x=Float64Array.from(mask,m=>m===2?1:m===1?fraction:0),next=zeros(n)
 for(let step=0;step<=iterations;step++){
  const density=filter(x),{compliance,benefit,results}=solve(density)
  history.push(compliance)
  progress?.({step,iterations,compliance,nx:g.nx,ny:g.ny,density})
  if(step===iterations)return {grid:g,density,history,results}
  const gain=filter(benefit)
  for(const flip of flips)for(const i of free){
   const j=flip(i)
   if(j>i)gain[i]=gain[j]=(gain[i]+gain[j])/2
  }
  let peak=0
  for(const i of free)peak=Math.max(peak,gain[i])
  if(!(peak>0))throw Error('Web design · No loaded path through the design space.')
  for(const i of free)gain[i]=x[i]*Math.sqrt(Math.max(1e-14,gain[i]/peak))
  let low=0,high=1000
  for(let pass=0;pass<64;pass++){
   const mid=(low+high)/2
   let volume=0
   for(const i of free){
    next[i]=Math.max(.001,x[i]-.2,Math.min(1,x[i]+.2,gain[i]/mid))
    volume+=next[i]
   }
   if(volume>fraction*g.free)low=mid
   else high=mid
  }
  for(const i of free)x[i]=next[i]
 }
}
// A separate solid/air solve screens the fitted profile on the same grid.
// Exclude empty elements entirely. Never use the SIMP stiffness floor to
// bridge a gap in the finished part.
function recheck(g,inside){
 const mask=g.mask.map((m,i)=>inside[i]?m:0)
 if(g.mask.some((m,i)=>m===2&&!mask[i])||!design.connected(g,mask))
  return {warning:'The grid cannot resolve the fitted connections. Refine the grid and reanalyse.'}
 const {compliance,results}=analyzer({...g,mask})(new Float64Array(g.n).fill(1))
 return {compliance,results}
}
globalThis.WebOptimize={optimize,recheck}
if(node)module.exports=globalThis.WebOptimize
})()
