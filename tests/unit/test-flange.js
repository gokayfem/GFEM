'use strict'
const assert=require('node:assert/strict')
const {flangeMesh}=require('../../src/models/flange')
const {solve,preset,entry}=require('../../src/models/model')
const flange={outer:120,bore:40,bolt:12,thick:12,length:54}
const close=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b)
const hexFaces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]]
const key=q=>q.slice().sort((a,b)=>a-b).join(',')

// With straight extrusion, det(J) is a positive constant times the signed
// planar bilinear determinant. The latter is affine and attains its minimum
// at a corner. Test all corners as well as extruded column correspondence.
function jacobians({X,H}){
 for(const h of H){
  const q=[0,1,3,2].map(i=>X[h[i]])
  const lo=X[h[0]][0],hi=X[h[4]][0]
  assert(lo<hi)
  for(let j=0;j<4;j++){
   const [x,y,z]=X[h[j]]
   assert.equal(x,lo)
   assert.deepEqual(X[h[j+4]],[hi,y,z])
   const [,a,b]=q[j],[,c,d]=q[(j+1)%4],[,e,f]=q[(j+3)%4]
   const det=(c-a)*(f-b)-(d-b)*(e-a)
   assert(det>.38*Math.hypot(c-a,d-b)*Math.hypot(e-a,f-b))
  }
 }
}
function check(n){
 const m=flangeMesh({flange,n}),{X,H,Q,split}=m
 jacobians(m)
 assert.equal(new Set(H.flat()).size,X.length)
 assert.equal(new Set(X.map(p=>p.join())).size,X.length)
 const {outer,bore,bolt,thick,length}=flange
 const count=new Map()
 for(const [i,h] of H.entries()){
  assert(h.every(j=>i<split?X[j][0]<=thick:X[j][0]>=thick))
  for(const face of hexFaces){
   const id=key(face.map(j=>h[j]))
   count.set(id,1+(count.get(id)||0))
  }
 }
 const sides=Array(6).fill(0),net=[0,0,0],L=length-thick
 for(const {nodes,area,areaVec,elem,side} of Q){
  const id=key(nodes)
  assert.equal(count.get(id),1)
  count.delete(id)
  assert(nodes.every(i=>H[elem].includes(i)))
  const centroid=(ids,d)=>ids.reduce((s,i)=>s+X[i][d],0)/ids.length
  const outward=areaVec.reduce((s,v,d)=>s+v*(centroid(nodes,d)-centroid(H[elem],d)),0)
  assert(outward>0)
  areaVec.forEach((v,d)=>net[d]+=v)
  sides[side]+=area
  for(const j of nodes){
   const [x,y,z]=X[j]
   if(side===0){
    const a=Math.abs(y),b=Math.abs(z)
    close(Math.hypot(Math.max(a,b)-.38*outer,Math.min(a,b)),bolt/2)
   }
   if(side===2)close(Math.hypot(y,z),bore/2)
   if(side===1||side===3||side===4)close(x,side===1?length:side===3?0:thick)
   if(side===5)close(Math.hypot(y,z),elem<split?outer/2:.26*outer)
  }
 }
 assert([...count.values()].every(v=>v===2))
 close(Math.hypot(...net),0)
 const N=2*(n+4)
 const perimeter=(diameter,s=N)=>s*diameter*Math.sin(Math.PI/s)
 const area=(diameter,s=N)=>s*diameter**2*Math.sin(2*Math.PI/s)/8
 const end=area(.52*outer)-area(bore)
 const base=area(outer)-area(bore)-4*area(bolt,N/2)
 const exact=[4*perimeter(bolt,N/2)*thick,end,perimeter(bore)*length,
   base,base-end,perimeter(outer)*thick+perimeter(.52*outer)*L]
 sides.forEach((a,i)=>close(a,exact[i]))
 const width=3*(1+Math.max(...H.map(h=>Math.max(...h)-Math.min(...h))))
 assert(3*X.length*width*16<30*1024**2)
 console.log(n,'flange level · Hex8',H.length,'· nodes',X.length,'· band width',width)
 return end*L+base*thick
}
for(const n of [4,8,12]){
 const volume=check(n)
 const s=solve({...preset(10),flange,n,bc:'clamp',
  loads:[entry('total',1,15000),entry('couple',1,150,2)]})
 close(s.volume,volume)
 close(s.reaction[0][0],-15000)
 close(s.reaction[1][2],-150000)
 close(s.U.reduce((a,v,i)=>a+v.reduce((sum,u,j)=>sum+u*s.f[i][j],0),0),2*s.energy)
 for(const outer of [10,1000]) for(const b of [.15,.45]) for(const d of [.05,.15]){
  const thick=(b===.15?.04:.2)*outer,length=thick+(d===.05?.8:.08)*outer
  jacobians(flangeMesh({n,flange:{outer,bore:b*outer,bolt:d*outer,thick,length}}))
 }
}
const p={...preset(10),flange,n:4,tip:{E:110,nu:.3,alpha:12,rho:4800}}
const s=solve(p)
s.m.material.forEach(([E],i)=>assert.equal(E,1000*(i<s.m.split?p.E:p.tip.E)))
const edited=solve({...p,flange:{...flange,length:72}})
assert(edited.volume>s.volume && edited.energy>s.energy)
for(const bc of ['clamp','bushing']){
 const q={...p,bc,mount:[1500,500,500],holes:[true,false,true,true]}
 const release=solve(q)
 assert(!release.blocked)
 assert(release.holes[1].every(i=>release.R[i].every(v=>v===0)))
 assert(Math.abs(release.reaction[0][0]+15000)<1e-4)
 assert(solve({...q,holes:q.holes.map(()=>false)}).blocked)
}
const pressure=solve({...p,loads:Array.from({length:6},(_,i)=>entry('pressure',i,1))})
assert(Math.hypot(...pressure.force[0])<1e-6)
assert(Math.hypot(...pressure.force[1])<1e-5)
for(const bad of [{length:12},{bolt:0},{bore:75},{thick:NaN},{outer:Infinity}])
 assert.throws(()=>flangeMesh({n:8,flange:{...flange,...bad}}),/must be between/)
assert.throws(()=>flangeMesh({n:5,flange}),/supported/)
console.log('Four-hole flange checks passed')
