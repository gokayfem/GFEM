'use strict'
const assert=require('node:assert/strict')
const {Shell3,Shell4}=require('../../src/solver/structural')
const props={E:200,nu:.25,thickness:2}
const iso={t:2,E1:200,E2:200,nu12:.25,G12:80,angle:37}
const ply={t:1,E1:120,E2:40,nu12:0,G12:20,angle:0}
const cross={...ply,angle:90}
function close(a,b){
 assert.equal(a.length,b.length)
 a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<=1e-10*Math.max(1,Math.abs(b[i])),v+' vs '+b[i]))
}
for(const shell of [Shell3,Shell4]){
 const X=[[0,0,0],[3,0,0],[3,2,0],[0,2,0]].slice(0,shell.nodes)
 const make=(layers,p)=>shell.make(X,{...props,layers,...p})
 const ref=make(),u=X.flatMap((_,j)=>Array.from({length:6},(_,i)=>Math.sin(6*j+i)))
 for(const stack of [[iso],[{...iso,t:.6},{...iso,t:1.4,angle:-18}]]){
  const el=make(stack)
  close(el.k,ref.k)
  close([el.energy(u)],[ref.energy(u)])
  const samples=el.sample(u)
  ref.sample(u).forEach((v,i)=>close(samples[(i>>1)*2*stack.length+(i%2)*(2*stack.length-1)],v))
  el.resultants(u).forEach(({N,M,Q},i)=>{
   const other=ref.resultants(u)[i]
   close(N,other.N);close(M,other.M);close(Q??[],other.Q??[])
  })
 }
 const stretch=X.flatMap(([x])=>[x,0,0,0,0,0])
 // At 45 degrees, unit ex gives e1=e2=.5 and gamma12=-1.
 for(const sign of [1,-1]){
  const el=make([{...ply,t:2,angle:45*sign}])
  el.sample(stretch).forEach(s=>close(s.slice(0,4),[60,20,0,20*sign]))
 }
 const bend=X.flatMap(([x])=>[0,0,x*x/2,0,-x,0])
 const area=shell===Shell3?3:6
 for(const sign of [1,-1]){
  const el=make(sign===1?[ply,cross]:[cross,ply])
  const faces=el.sample(stretch)
  assert.equal(faces.length,shell.nodes*4)
  el.resultants(stretch).forEach(({N,M},i)=>{
   close(N,[160,0,0]);close(M,[-40*sign,0,0])
   close(faces.slice(4*i,4*i+4).map(v=>v[0]),sign===1?[120,120,40,40]:[40,40,120,120])
  })
  el.resultants(bend).forEach(({N,M})=>{
   close(N,[40*sign,0,0]);close(M,[-160/3,0,0])
  })
  const mixed=stretch.map((v,i)=>v+bend[i])
  close([el.energy(mixed)-el.energy(stretch)-el.energy(bend)],[area*40*sign])
 }
 for(const bad of [null,{},[],[null],[ply],[{...iso,extra:1}],Array(2)]){
  assert.throws(()=>make(bad),/layers/)
 }
 for(const bad of [{angle:'0'},{nu12:1},{E1:0},{G12:-1},{E2:Infinity},{t:0}]){
  assert.throws(()=>make([{...iso,...bad}]),/layers/)
 }
 assert.throws(()=>make([iso],{eigen:.01}),/eigen/)
}
console.log('Shell3/4 laminate equivalence, off-axis stress, coupling and validation passed')
