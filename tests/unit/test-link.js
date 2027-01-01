'use strict'
const assert=require('node:assert/strict')
const {solve,preset,entry}=require('../../src/models/model')
const close=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b)
const p={...preset(1),arch:false,link:true,bc:'clamp',n:4}
const key=q=>q.slice().sort((a,b)=>a-b).join()
const hexFaces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]]
for(const n of [4,8,12]){
 const a=solve({...p,n}),m=a.m,counts=new Map()
 assert.equal(m.H.length,64*n+4*n*n)
 // Every boundary facet appears exactly once; every interior facet is shared.
 for(const h of m.H)for(const f of hexFaces){
  const id=key(f.map(j=>h[j]))
  counts.set(id,(counts.get(id)||0)+1)
 }
 for(const {nodes} of m.Q){
  const id=key(nodes)
  assert.equal(counts.get(id),1)
  counts.delete(id)
 }
 assert([...counts.values()].every(c=>c===2))
 for(let k=0;k<2;k++){
  assert.equal(a.ends[k].length,4*n*3)
  for(const i of a.ends[k]){
   const [x,y]=m.X[i]
   close(Math.hypot(x-(k?103:24),y),k?7:10)
  }
 }
 // Polygonal perimeter times bore thickness.
 close(a.applied[0].area,4*n*2*7*Math.sin(Math.PI/(4*n))*14)
 close(a.reaction[0][0],-9600)
 assert(Math.hypot(...a.reaction[1])<1e-4)
 const work=a.U.reduce((s,u,i)=>s+u[0]*a.f[i][0],0)
 close(work,2*a.energy)
 console.log(n, 'link divisions · peak sampled stress (MPa)',Math.max(...a.vm),'· energy (N mm)',a.energy)
}
const q=solve({...p,loads:[],weight:true})
close(q.force[0][2],-q.volume*p.rho*1e-9*9.80665)
const remote=solve({...p,base:1,loads:[entry('remote',0,-900,0,[0,2,0])]})
close(remote.reaction[1][2],-1800)
const moved=solve({...p,bc:'custom',custom:[.1,0,0,.1,0,0],loads:[]})
assert(Math.max(...moved.vm)<1e-6)
const b=solve({...p,tip:{E:200,nu:.3,alpha:12,rho:7900}})
for(const [i,h] of b.m.H.entries()){
 const xs=h.map(j=>b.m.X[j][0])
 if(b.m.material[i][0]===200000)assert(Math.min(...xs)>=60)
 else assert(Math.max(...xs)<=60)
}
assert.equal(solve({...p,bc:'free'}).modes.length,6)
const closed=solve({...p,loads:Array.from({length:6},(_,i)=>entry('pressure',i,1))})
assert(Math.hypot(...closed.force[0])<1e-6)
assert(Math.hypot(...closed.force[1])<1e-5)
solve(p)
// Geometry edits cannot reuse the previous factor or assembly.
const bar=solve({...p,link:false})
assert(bar.U.length===45)
close(solve({...p,loads:[],weight:true}).res,0)
console.log('Double eye link checks passed')

