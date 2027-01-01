// Unloaded, undamped small oscillations. Units mm, N, tonne, s.
;(()=>{
'use strict'
const zeros=n=>new Float64Array(n)
const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0)
solveModes.validate=function({m,count:r,T,d,b,cells}){
 const k=m.modal.count
 if(k>r||r>256)throw Error('Modal analysis requires at least modal.count and at most 256 free DOFs.')
 if((T?.offset||d).some(x=>x!==0)||b.some(x=>x!==0)||cells.some(c=>c.pr.eigen))
  throw Error('Modal analysis requires homogeneous constraints and zero eigenstrain.')
}
function solveModes(ctx){
 solveModes.validate(ctx)
 const {m,n,w,rt,cells,rows,count:r,T,d,b,index,fixed,mass,apply,expand}=ctx
 const k=m.modal.count
 // Assemble T' K T and T' M T with the same rows used by the static solver.
 const K=zeros(r*r),M=zeros(r*r),V=zeros(r*r),lambda=zeros(r)
 cells.forEach(({local,h},c)=>{
  for(let i=0;i<h.length;i++)for(let j=0;j<h.length;j++){
   const p=i*h.length+j
   for(const [a,s] of rows[h[i]])for(const [z,t] of rows[h[j]]){
    K[a*r+z]+=s*t*local.k[p]
    M[a*r+z]+=s*t*mass[c][p]
   }
  }
 })
 try{rt.call('gfem_modes',K.slice(),M.slice(),V,lambda)}catch(e){
  if(e.message.includes('(-4)'))throw Error('Modal stiffness must be positive definite. Check supports and free motions.')
  if(e.message.includes('(-5)'))throw Error('Modal mass must be positive definite. Check density and rotary inertia.')
  throw e
 }
 // Include fixed-node couplings in M e for uniform base translations.
 const totalMass=[],base=[0,1,2].map(j=>{
  const e=zeros(n)
  for(const row of index)if(row[j]>=0)e[row[j]]=1
  const y=apply(mass,e)
  totalMass.push(dot(e,y))
  return y
 })
 if(!totalMass.every(Number.isFinite))throw Error('Nonfinite modal mass.')
 const modes=Array.from(lambda.keys()).sort((a,b)=>lambda[a]-lambda[b]).slice(0,k).map(i=>{
  const eigenvalue=lambda[i],omega=Math.sqrt(eigenvalue),frequency=omega/(2*Math.PI)
  const q=V.subarray(i*r,(i+1)*r),u=zeros(n)
  rows.forEach((row,j)=>{for(const [a,s] of row)u[j]+=s*q[a]})
  const effectiveMass=base.map(y=>dot(u,y)**2)
  const force=zeros(r),inertia=zeros(r)
  for(let j=0;j<r;j++)for(let a=0;a<r;a++){
   force[j]+=K[j*r+a]*q[a]
   inertia[j]+=M[j*r+a]*q[a]
  }
  const err=force.map((v,j)=>v-eigenvalue*inertia[j])
  const residual=Math.hypot(...err)/(Math.hypot(...force)+eigenvalue*Math.hypot(...inertia))
  if(!(residual<1e-7&&Math.abs(dot(q,inertia)-1)<1e-8&&effectiveMass.every(Number.isFinite)))
   throw Error('Modal residual or mass normalization check failed for mode '+(i+1)+'.')
  return {frequency,omega,eigenvalue,U:expand(u),residual,effectiveMass}
 })
 return {modal:{modes,totalMass,free:r},U:modes[0].U,fixed:expand(T?.constrained||fixed),
  solver:{method:'jacobi',entries:r*r,free:r},nd:n,width:w,residual:Math.max(...modes.map(mode=>mode.residual))}
}
if(typeof module!=='undefined')module.exports=solveModes
else globalThis.solveModes=solveModes
})()
