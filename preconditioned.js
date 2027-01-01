// Structural PCG driver for the two opt-in preconditioners. Blood
// generates and scatters the same element stiffness as the direct solve.
;(()=>{
'use strict'
const F=n=>new Float64Array(n)
function create(ptr,col,L,ids,kind,rt){
 const n=ids.length,nnz=2*col.length-n
 if(n>160000||nnz>8000000)throw Error('Multilevel PCG capacity exceeded.')
 const row=new Uint32Array(n+1)
 for(let i=0;i<n;i++){
  if(col[ptr[i]]!==i||!(L[ptr[i]]>0))throw Error('PCG needs a positive diagonal.')
  row[i+1]+=ptr[i+1]-ptr[i]
  for(let t=ptr[i]+1;t<ptr[i+1];t++)row[col[t]+1]++
 }
 for(let i=0;i<n;i++)row[i+1]+=row[i]
 const columns=new Uint32Array(nnz),val=F(nnz),head=row.slice(0,n)
 for(let i=0;i<n;i++)for(let t=ptr[i];t<ptr[i+1];t++){
  const j=col[t],a=L[t]
  if(!Number.isFinite(a))throw Error('Nonfinite PCG stiffness.')
  columns[head[i]]=j;val[head[i]++]=a
  if(i!==j){columns[head[j]]=i;val[head[j]++]=a}
 }
 const node=typeof module!=='undefined'
 const build=kind==='mg'?(node?require('./mg'):GFEMMG):kind==='schwarz'?(node?require('./schwarz'):GFEMSchwarz):null
 if(!build)throw Error('Unknown PCG preconditioner.')
 const prec=build({n,ids,row,col:columns,val})
 return runner(rt,ptr,col,L,n,prec.pack(),prec.info)
}
// Drop setup graphs and maps before retaining the operator for subsequent loads.
// One native call includes every Krylov iteration and the final residual check.
function runner(rt,ptr,col,L,n,{h,d,size},info){
 const r=F(n),p=F(n),y=F(n),work=F(size)
 return {info,entries:d.length+Math.ceil(h.length/2)+3*n+size,
  solve(rhs,out){rt.call('gfem_pcgm',ptr,col,L,rhs,h,d,out,r,p,y,work)}}
}
if(typeof module!=='undefined')module.exports=create
else globalThis.GFEMPreconditioned=create
})()
