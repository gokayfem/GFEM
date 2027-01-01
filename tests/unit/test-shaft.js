'use strict'
const assert=require('node:assert/strict')
const {shaftMesh}=require('../../src/models/shaft')
const {solve,preset,entry}=require('../../src/models/model')
const shaft={length:140,outer:44,inner:20,seat:32}
const p={...preset(1),shaft,bc:'clamp',nu:0,n:4}
const R=shaft.outer/2,r=shaft.inner/2,a=shaft.seat/2,L=shaft.length
const close=(u,v,tol=1e-8)=>assert(Math.abs(u-v)<=tol*Math.max(1,Math.abs(v)),u+' != '+v)
const faces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]]
const key=nodes=>[...nodes].sort((a,b)=>a-b).join()
const mean=(nodes,X,d)=>nodes.reduce((s,i)=>s+X[i][d],0)/nodes.length
const polygonFactor=k=>k*Math.sin(2*Math.PI/k)/2

for(const patch of [{length:NaN},{outer:'44'},{seat:45},{seat:20},{inner:31.9},{inner:.1},{length:1},{length:10001}]){
 assert.throws(()=>shaftMesh({...p,shaft:{...shaft,...patch}}))
}
assert.throws(()=>shaftMesh({...p,n:24}))
let previousError=Infinity
for(const [n,ncells,band] of [[4,256,168],[8,768,249],[12,1536,321]]){
 const {X,H,Q}=shaftMesh({...p,n})
 const occurrences=new Map()
 assert.equal(H.length,ncells)
 assert.equal(X.length,12*n*(n+5))
 // Every closed face is shared by two elements, including at the seam.
 H.forEach((h,e)=>{
  assert(3*(1+Math.max(...h)-Math.min(...h))<=band)
  assert(h.every(j=>e<H.length/2?X[j][0]<=L/2:X[j][0]>=L/2))
  for(const f of faces){
   const id=key(f.map(i=>h[i]))
   occurrences.set(id,(occurrences.get(id)||0)+1)
  }
 })
 for(const {elem,nodes,areaVec} of Q){
  const id=key(nodes)
  assert.equal(occurrences.get(id),1)
  occurrences.delete(id)
  const outward=areaVec.reduce((s,x,d)=>s+x*(mean(nodes,X,d)-mean(H[elem],X,d)),0)
  assert(outward>0)
 }
 assert([...occurrences.values()].every(i=>i===2))

 // A uniform tube in simple tension. Zero Poisson ratio removes the
 // lateral constraint effect of a clamped end. Use the polygonal area.
 const tube={...p,n,shaft:{...shaft,seat:shaft.outer}}
 const s=solve(tube),F=tube.loads[0].val,E=tube.E*1000
 const area=polygonFactor(4*n)*(R**2-r**2)
 assert.equal(new Set(s.m.Q.map(f=>f.side)).size,6)
 close(s.applied[0].area,area)
 close(s.volume,L*area)
 close(s.massKg,tube.rho*s.volume*1e-9)
 close(s.reaction[0][0],-F)
 for(const v of s.sxx)close(v,F/area)
 s.U.forEach(([u],i)=>close(u,s.m.X[i][0]*F/(E*area)))

 // Compare actual end rotations with T L / (G J) for a circular annulus.
 // Faceting and the discrete distribution of the applied moment both
 // affect the error. The two radial layers are fixed at all resolutions.
 const T=1e5,G=E/(2*(1+tube.nu)),J=Math.PI*(R**4-r**4)/2
 const tip=T*L/(G*J)
 const t=solve({...tube,loads:[entry('couple',1,T/1000,0)]})
 close(t.reaction[1][0],-T)
 const error=Math.max(...t.ends[1].map(i=>{
  const [,y,z]=t.m.X[i],[,v,w]=t.U[i]
  return Math.abs((y*w-z*v)/(y*y+z*z)/tip-1)
 }))
 assert(error<previousError && error<.06)
 assert(Math.abs(t.twist/tip-1)<=error+1e-12)
 previousError=error
 console.log(ncells,'shaft cells · maximum relative tip rotation error',error)
}
assert(previousError<.01)

// Stepped profile volume from two polygonal frusta and three prisms.
const s=solve({...p,tip:{E:210,nu:.3,rho:7850,alpha:12}})
const V=L*polygonFactor(4*p.n)*(3*a*a/8+(a*a+a*R+R*R)/24+R*R/2-r*r)
close(s.volume,V)
s.m.H.forEach((h,e)=>close(s.m.material[e][0],mean(h,s.m.X,0)<L/2?70000:210000))
const closed=solve({...p,loads:Array.from({length:6},(_,i)=>entry('pressure',i,1))})
assert(Math.hypot(...closed.force[0])<1e-6)
assert(Math.hypot(...closed.force[1])<1e-5)
// A dimensional change at fixed resolution must invalidate both caches.
close(solve({...p,shaft:{...shaft,length:L*1.5}}).volume,V*1.5)
console.log('Shaft checks passed')
