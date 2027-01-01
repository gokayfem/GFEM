'use strict'
const assert=require('node:assert/strict')
const schwarz=require('../../src/solver/schwarz')
assert.equal(globalThis.GFEMSchwarz,schwarz)
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
function chain(n){
 const ids=[],col=[],val=[],row=[0]
 for(let i=0;i<n;i++){
  ids.push(6*i+1)
  if(i){col.push(i-1);val.push(-1)}
  col.push(i);val.push(2)
  if(i<n-1){col.push(i+1);val.push(-1)}
  row.push(col.length)
 }
 return {n,ids,col,row,val}
}
function multiply({row,col,val},x){
 return x.map((_,i)=>{
  let s=0
  for(let k=row[i];k<row[i+1];k++)s+=val[k]*x[col[k]]
  return s
 })
}
const small=chain(3)
small.ids=[1,8,6]
const exact=schwarz(small)
assert.equal(exact.info.subdomains,1)
const y=exact.apply([0,0,4],new Float64Array(3))
y.forEach((v,i)=>assert.ok(Math.abs(v-i-1)<1e-13))
assert.throws(()=>schwarz({...small,ids:[1,1,2]}),/Duplicate/)
assert.throws(()=>schwarz({...small,val:small.val.map(()=>0)}),/pivot/)
assert.throws(()=>schwarz({n:300001}),/300000/)
assert.equal(schwarz(chain(0)).apply([],[]).length,0)

const n=480,A=chain(n),M=schwarz(A)
assert.equal(M.info.subdomains,5)
assert.equal(M.info.overlapDofs,8)
assert.equal(M.info.coarseDofs,5)
assert.ok(M.info.maxLocalDofs<=144)
const vector=f=>Float64Array.from({length:n},(_,i)=>f(i))
const u=vector(i=>Math.cos(i*.17)),v=vector(i=>Math.sin(i*.25))
const Mu=M.apply(u,new Float64Array(n)),Mv=M.apply(v,new Float64Array(n))
assert.ok(dot(u,Mu)>0&&dot(v,Mv)>0)
assert.ok(Math.abs(dot(u,Mv)-dot(v,Mu))<1e-10)
assert.deepEqual(schwarz(A).apply(u,new Float64Array(n)),Mu)
assert.deepEqual(M.apply(v.slice(),Mv.slice()),Mv)
const inplace=u.slice()
assert.deepEqual(M.apply(inplace,inplace),Mu)

// Unit end force. The discrete Dirichlet solution is a linear ramp.
function pcg(apply){
 const x=new Float64Array(n),b=vector(i=>+(i===n-1)),r=b.slice(),z=apply(r,new Float64Array(n)),p=z.slice()
 let rho=dot(r,z)
 for(let iter=1;iter<=n;iter++){
  const q=multiply(A,p),alpha=rho/dot(p,q)
  for(let i=0;i<n;i++){x[i]+=alpha*p[i];r[i]-=alpha*q[i]}
  if(dot(r,r)<1e-20){
   const error=multiply(A,x).map((s,i)=>s-b[i])
   assert.ok(dot(error,error)<1e-19)
   x.forEach((s,i)=>assert.ok(Math.abs(s-(i+1)/(n+1))<1e-8))
   return iter
  }
  apply(r,z)
  const next=dot(r,z)
  for(let i=0;i<n;i++)p[i]=z[i]+next/rho*p[i]
  rho=next
 }
 assert.fail('PCG did not converge')
}
const jacobi=pcg((r,z)=>{for(let i=0;i<n;i++)z[i]=r[i]/2;return z})
const iterations=pcg(M.apply)
assert.ok(iterations<jacobi/2)
// Interleaved translation axes, one prescribed DOF, coupled stiffness.
const coupled=chain(211)
coupled.ids=coupled.ids.map((_,i)=>i+(i>=12?1:0))
const C=schwarz(coupled)
assert.equal(C.info.coarseDofs,9)
const a=u.slice(0,211),b=v.slice(0,211)
const Ca=C.apply(a,a.slice()),Cb=C.apply(b,b.slice())
assert.ok(dot(a,Ca)>0&&dot(b,Cb)>0)
assert.ok(Math.abs(dot(a,Cb)-dot(b,Ca))<1e-10)
console.log('Schwarz passed',M.info,{iterations,jacobi})
