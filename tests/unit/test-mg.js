'use strict'
const assert=require('node:assert/strict')
const mg=require('../../src/solver/mg')
const vec=n=>new Float64Array(n)
const small={n:2,row:[0,2,4],col:[1,0,0,1],val:[1,2,1,2],ids:[2,3]}
assert.equal(globalThis.GFEMMG,mg)
assert.throws(()=>mg({...small,val:[1,0,1,2]}),/diagonal/)
assert.throws(()=>mg({...small,val:[3,2,3,2]}),/positive definite/)
assert.throws(()=>mg({...small,col:[1,1,0,1]}),/entry/)
assert.throws(()=>mg({...small,val:[1,2,NaN,2]}),/entry/)
const sol=mg(small).apply([1,2],vec(2))
assert.ok(Math.abs(sol[0])+Math.abs(sol[1]-1)<1e-14)

function beam(size){
 const m=require('../../src/mesh/mesh-tools').create({size,boxes:[{id:'Beam',min:[0,0,0],max:[96,24,24]}]})
 m.supports=[{group:'Beam_Xmin',values:[0,0,0]}]
 m.loads=[{kind:'force',group:'Beam_Xmax',vector:[0,0,-100]}]
 const c=require('../../src/mechanics/elements').prepare(m,require('../../src/models/model').getGFEM())
 const ids=[],active=new Int32Array(c.n).fill(-1)
 for(let i=0;i<c.n;i++)if(!c.fixed[i]){
  active[i]=ids.length
  ids.push(i)
 }
 const n=ids.length,rows=ids.map(()=>new Map())
 for(const {h,local} of c.cells)for(let i=0;i<h.length;i++){
  const entries=rows[active[h[i]]]
  if(!entries)continue
  for(let j=0;j<h.length;j++){
   const a=active[h[j]]
   if(a>=0)entries.set(a,(entries.get(a)||0)+local.k[i*h.length+j])
  }
 }
 const row=[0],col=[],val=[]
 for(const entries of rows){
  for(const [j,x] of entries){col.push(j);val.push(x)}
  row.push(col.length)
 }
 return {n,ids,row,col,val,b:Float64Array.from(ids,i=>c.f[i]),diag:rows.map((r,i)=>r.get(i))}
}

function dot(a,b){
 let t=0
 for(let i=0;i<a.length;i++)t+=a[i]*b[i]
 return t
}
function pcg({n,row,col,val,b},apply){
 const x=vec(n),p=vec(n),r=b.slice(),z=vec(n),y=vec(n)
 function multiply(v){
  for(let i=0;i<n;i++){
   let t=0
   for(let k=row[i];k<row[i+1];k++)t+=val[k]*v[col[k]]
   y[i]=t
  }
 }
 let prev=1
 for(let iter=1;iter<=500;iter++){
  apply(r,z)
  const rho=dot(r,z)
  assert.ok(rho>0)
  for(let i=0;i<n;i++)p[i]=z[i]+rho/prev*p[i]
  multiply(p)
  const alpha=rho/dot(p,y)
  for(let i=0;i<n;i++){
   x[i]+=alpha*p[i]
   r[i]-=alpha*y[i]
  }
  if(dot(r,r)<=1e-18*dot(b,b)){
   multiply(x)
   for(let i=0;i<n;i++)y[i]-=b[i]
   assert.ok(dot(y,y)<4e-18*dot(b,b))
   return {iter,x}
  }
  prev=rho
 }
 assert.fail('PCG convergence')
}

function checkSPD(A){
 const {apply,info}=mg(A)
 const u=Float64Array.from(A.ids,i=>Math.sin(i)),v=Float64Array.from(A.ids,i=>Math.cos(i*.3))
 const a=apply(u,vec(A.n)),b=apply(v,vec(A.n))
 assert.ok(dot(u,a)>0&&dot(v,b)>0)
 assert.ok(Math.abs(dot(u,b)-dot(v,a))<1e-11*Math.sqrt(dot(u,a)*dot(v,b)))
 assert.deepEqual(apply(u,b.fill(NaN)),a)
 assert.throws(()=>apply(u,u),/separate/)
 assert.ok(info.entries<=4*A.val.length)
 return {apply,info}
}
const ids=Array.from({length:180},(_,i)=>3*i+(i%3))
const identity={n:ids.length,row:ids.map((_,i)=>i).concat(ids.length),ids,col:ids.map((_,i)=>i),val:ids.map(()=>1)}
assert.equal(checkSPD(identity).info.levels,1)
for(const size of [6,4]){
 const A=beam(size),{apply,info}=checkSPD(A)
 assert.ok(info.levels>=3)
 const jacobi=pcg(A,(r,z)=>{for(let i=0;i<A.n;i++)z[i]=r[i]/A.diag[i]})
 const result=pcg(A,apply)
 console.log(info.sizes,'Jacobi',jacobi.iter,'MG',result.iter)
 assert.ok(result.iter<jacobi.iter)
 const dif=result.x.map((v,i)=>v-jacobi.x[i])
 assert.ok(dot(dif,dif)<1e-14*dot(result.x,result.x))
}
// Irregular partial restraints and permuted active numbering.
const partial={n:180,ids:ids.map((_,i)=>2*((53*i)%180)),row:[0],col:[],val:[]}
for(let i=0;i<180;i++){
 for(let j=0;j<180;j++){
  const distance=Math.abs(partial.ids[i]-partial.ids[j])
  if(distance===0||distance===6){
   partial.col.push(j)
   partial.val.push(distance?-1:2)
  }
 }
 partial.row.push(partial.col.length)
}
assert.ok(checkSPD(partial).info.levels>1)
assert.throws(()=>mg({...partial,ids:ids.map(()=>0)}),/duplicate/)
