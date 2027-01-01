// Lowest modes by block inverse iteration and Rayleigh–Ritz projection.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const zeros=n=>new Float64Array(n)
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
function check(ok,message){if(!ok)throw Error('Sparse modes: '+message)}
function dot(x,y){
 let s=0,i=0
 // Keep the original accumulation order, including for nearly parallel vectors.
 for(;i+3<x.length;i+=4){
  s+=x[i]*y[i];s+=x[i+1]*y[i+1]
  s+=x[i+2]*y[i+2];s+=x[i+3]*y[i+3]
 }
 for(;i<x.length;i++)s+=x[i]*y[i]
 return s
}
function axpy(x,s,y){
 let i=0
 for(;i+3<x.length;i+=4){
  x[i]+=s*y[i];x[i+1]+=s*y[i+1]
  x[i+2]+=s*y[i+2];x[i+3]+=s*y[i+3]
 }
 for(;i<x.length;i++)x[i]+=s*y[i]
}
function scale(x,s){for(let i=0;i<x.length;i++)x[i]*=s}
// Gather each element once per product. Reuse its local vector across rows
// without changing either the local dot products or the scatter order.
function operator(cells,mats,n){
 let size=0
 for(const {h} of cells)size=Math.max(size,h.length)
 const local=zeros(size)
 return x=>{
  const y=zeros(n)
  for(let c=0;c<cells.length;c++){
   const a=mats[c]
   if(!a)continue
   const h=cells[c].h,d=h.length
   for(let j=0;j<d;j++)local[j]=x[h[j]]
   let k=0
   for(let i=0;i<d;i++){
    let v=0,j=0
    for(;j+3<d;j+=4){
     v+=a[k++]*local[j];v+=a[k++]*local[j+1]
     v+=a[k++]*local[j+2];v+=a[k++]*local[j+3]
    }
    for(;j<d;j++)v+=a[k++]*local[j]
    y[h[i]]+=v
   }
  }
  return y
 }
}
// Reorthogonalize in the physical mass metric. Recompute Mx after
// cancellation so later Ritz residuals do not inherit a stale product.
function orthogonalize(U,applyM){
 const MU=[]
 for(let j=0;j<U.length;j++){
  const x=U[j]
  for(let pass=0;pass<2;pass++)for(let i=0;i<j;i++)axpy(x,-dot(x,MU[i]),U[i])
  const y=applyM(x),norm=Math.sqrt(dot(x,y))
  check(norm>0&&Number.isFinite(norm),'Iteration lost rank. Adjust subspace size or inspect mass.')
  scale(x,1/norm);scale(y,1/norm)
  MU.push(y)
 }
 return MU
}
function project(U,MU,applyK,rt){
 const p=U.length,n=U[0].length
 const K=zeros(p*p),M=zeros(p*p),V=zeros(p*p),lambda=zeros(p)
 for(let j=0;j<p;j++){
  const y=applyK(U[j])
  for(let i=0;i<=j;i++){
   K[j*p+i]=K[i*p+j]=dot(U[i],y)
   M[j*p+i]=M[i*p+j]=dot(U[i],MU[j])
  }
 }
 rt.call('gfem_modes',K,M,V,lambda)
 const order=seq(p,i=>i).sort((a,b)=>lambda[a]-lambda[b])
 return order.map(i=>{
  const x=zeros(n)
  for(let j=0;j<p;j++)axpy(x,V[i*p+j],U[j])
  return x
 })
}
// The optional nodal load returns the static field from the same factor.
function run(model,options={},rt,_sample,load){
 const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
 check(options&&typeof options==='object'&&!Array.isArray(options),'Supply an options object.')
 for(const key of Object.keys(options))check(['count','tolerance','maxIterations','subspace','hex8iMass'].includes(key),'Unknown option '+key+'.')
 const {count:k=model.modal?.count??6,tolerance=1e-7,maxIterations=80}=options
 check(Number.isInteger(k)&&k>=1&&k<=32,'Request 1–32 modes.')
 check(Number.isFinite(tolerance)&&tolerance>=1e-12&&tolerance<=1e-5,'Residual tolerance must be in [1e-12, 1e-5].')
 check(Number.isInteger(maxIterations)&&maxIterations>=1&&maxIterations<=200,'maxIterations must be 1–200.')
 if('modal' in model)check(model.modal&&typeof model.modal==='object'&&Object.keys(model.modal).length===1&&Number.isInteger(model.modal.count)&&model.modal.count>0&&model.modal.count<=32,'Invalid model.modal settings.')
 const m={...model,modal:{count:k}}
 let ctx=lib.prepare(m,rt)
 const {hex8iMass='nodal'}=options
 check(['nodal','dynamic'].includes(hex8iMass),'Invalid hex8iMass.')
 if(hex8iMass==='dynamic')ctx=(node?require('./modal-mass'):globalThis.GFEMModalMass)(ctx)
 const {n,cells,count:r,T,d,b,mass,expand,restrict,index,rows}=ctx
 check(r>=k,'Requested more modes than free coordinates.')
 check(!(T?.offset||d).some(x=>x!==0)&&!b.some(x=>x!==0)&&!cells.some(c=>c.pr.eigen),'Use homogeneous constraints and zero eigenstrain.')
 const {subspace:p=Math.min(r,Math.max(2*k,k+10))}=options
 check(Number.isInteger(p)&&p>=k&&p<=Math.min(64,r),'Subspace must span the requested modes without exceeding 64 or the free dimension.')
 check(p*n<=2e6&&k*index.length<=250000,'Modal storage budget exceeded. Reduce the mesh or mode count.')
 const system=node?require('../solver/system'):globalThis.mechanicalSystem
 const {build}=system({...ctx,m:{...m,solver:'sparse'}})
 const stiffness=cells.map(c=>c.local.k)
 function factor(mats,label){
  try{return build(mats)}catch(e){throw Error('Sparse modal '+label+' factorization failed. '+e.message)}
 }
 // Verify positive mass on the whole reduced space, not just trial vectors.
 factor(mass,'mass')
 const solver=factor(stiffness,'stiffness')
 const applyM=operator(cells,mass,n),applyK=operator(cells,stiffness,n)
 const base=seq(3,j=>{
  const e=zeros(n)
  for(const row of index)if(row[j]>=0)e[row[j]]=1
  const y=applyM(e)
  return {y,total:dot(e,y)}
 })
 const totalMass=base.map(a=>a.total)
 check(totalMass.every(Number.isFinite),'Non-finite mass.')
 let seed=314159265
 function start(){
  const v=zeros(r),u=zeros(n)
  for(let i=0;i<r;i++){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0
   v[i]=seed/4294967296-.5
  }
  rows.forEach((row,i)=>{for(const [j,w] of row)u[i]+=w*v[j]})
  return u
 }
 let U=seq(p,start),worst=Infinity
 const slots=stiffness.reduce((sum,a)=>sum+a.length,0)
 const work=p*(5*slots+2*solver.info.entries+6*p*n)
 const convergence=[]
 for(let step=1;step<=maxIterations;step++){
  check(work*step<=6e9,'Iteration work limit exceeded. Reduce mesh, mode count or subspace.')
  // The block solver accepts up to 32 homogeneous loads at a time.
  for(let first=0;first<p;first+=32){
   const rhs=U.slice(first,first+32).map(u=>applyM(u).entries())
   const block=solver.columns(rhs)
   for(let i=0;i<block.length;i++)U[first+i]=block[i]
  }
  const MU=orthogonalize(U,applyM)
  U=project(U,MU,applyK,ctx.rt)
  const data=[]
  let orthogonality=0
  worst=0
  for(let j=0;j<k;j++){
   const x=U[j],mx=applyM(x),kx=applyK(x)
   const eigenvalue=dot(x,kx)/dot(x,mx)
   check(eigenvalue>0&&Number.isFinite(eigenvalue),'Invalid Ritz eigenvalue.')
   const force=restrict(kx),inertia=restrict(mx)
   const denom=Math.sqrt(dot(force,force))+eigenvalue*Math.sqrt(dot(inertia,inertia))
   axpy(force,-eigenvalue,inertia)
   const residual=Math.sqrt(dot(force,force))/denom
   check(Number.isFinite(residual),'Non-finite residual.')
   for(let i=0;i<=j;i++)orthogonality=Math.max(orthogonality,Math.abs(dot(U[i],mx)-Number(i===j)))
   worst=Math.max(worst,residual)
   const omega=Math.sqrt(eigenvalue)
   data.push({eigenvalue,omega,frequency:omega/(2*Math.PI),residual})
  }
  convergence.push(worst)
  if(worst>tolerance)continue
  check(orthogonality<=1e-8,'Mass orthogonality failed.')
  const modes=data.map((a,j)=>{
   const u=U[j],effectiveMass=base.map(({y})=>dot(y,u)**2)
   check(effectiveMass.every(Number.isFinite),'Invalid effective mass.')
   const mode={...a,U:expand(u),effectiveMass}
   if(hex8iMass==='dynamic')mode.internalShift=Array.from(u.subarray(n-3*cells.length))
   return mode
  }).sort((a,b)=>a.frequency-b.frequency)
  const curves={'Natural frequency · Hz':modes.map(({frequency},i)=>[i+1,frequency]),
   'Relative residual':modes.map(({residual},i)=>[i+1,residual])}
  const summary={'First · Hz':modes[0].frequency,'Last · Hz':modes.at(-1).frequency,'Free coordinates':r,'Modes':k,
   'Subspace':p,'Iterations':step,'Max residual':worst,'Mass orthogonality error':orthogonality,'Factor entries':solver.info.entries}
  if(hex8iMass==='dynamic')summary['Hex8I mass']='Dynamic'
  const out={summary,curves,abscissa:'Mode',modes,U:modes[0].U,totalMass,convergence}
  if(load&&k<r){
   const rhs=zeros(n)
   index.forEach((row,i)=>{for(let j=0;j<3;j++)if(row[j]>=0)rhs[row[j]]=load[i][j]})
   out.staticU=expand(solver.solve(rhs,d))
  }
  solver.dispose?.()
  return out
 }
 throw Error('Sparse modes did not converge in '+maxIterations+' iterations. Largest relative residual '+worst.toExponential(3)+'. Increase subspace or iteration limit.')
}
function example(){
 const model=(node?require('../models/modal-example'):globalThis.modalBeam)(32)
 model.name='Sparse modes · 32-cell cantilever'
 return {model,options:{count:6,tolerance:1e-7,maxIterations:80,subspace:16}}
}
function enhanced(){
 const model=(node?require('../models/modal-example'):globalThis.modalBeam)(64)
 model.name='Enhanced cantilever · 64 cells'
 for(const e of model.elements)e.type='Hex8I'
 return {model,options:{count:6,hex8iMass:'dynamic',subspace:48,tolerance:1e-7,maxIterations:80}}
}
const api={run,example,enhanced}
if(node)module.exports=api
else globalThis.GFEMSparseModes=api
})()
