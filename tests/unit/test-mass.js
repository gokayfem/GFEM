'use strict'
const assert=require('node:assert/strict')
const {types,topology}=require('../../src/mechanics/elements')
const mass=require('../../src/solver/mass')
const rho=7.85e-9
function close(a,b){assert.ok(Math.abs(a-b)<1e-12*Math.abs(b),a+' != '+b)}
function matrix(type,points,props={rho},mode){
 // Reverse the global numbering to exercise the connectivity map.
 const nodes=points.slice().reverse()
 const {cells}=topology({nodes,props,mode:mode??"stress",elements:[{type,nodes:nodes.map((_,i)=>nodes.length-1-i)}]})
 const d=cells[0].dofs.length,n=d*nodes.length,M=mass(cells[0],nodes)
 assert.ok(M instanceof Float64Array)
 assert.equal(M.length,n*n)
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  assert.equal(M[i*n+j],M[j*n+i])
  if(i%d!==j%d)assert.equal(M[i*n+j],0)
 }
 return v=>v.reduce((sum,a,i)=>sum+a*v.reduce((s,b,j)=>s+b*M[n*i+j],0),0)
}
function check(type,points,d,total,props,mode){
 const energy=matrix(type,points,props,mode)
 for(let k=0;k<d;k++)close(energy(points.flatMap(()=>Array.from({length:d},(_,i)=>+(i===k)))),total)
 return energy
}
const measure={Tri:.5,Quad:4,Tet:1/6,Hex:8,Wedge:1,Pyramid:4/3}
for(const [type,t] of Object.entries(types)){
 if(!t.dim)continue
 const family=type.match(/^[a-z]+/i)[0],volume=measure[family]
 const energy=check(type,t.nodes,t.dim,rho*volume*(t.dim===2?3:1),{rho,thickness:3})
 if(family==='Hex'){
  close(energy(t.nodes.flatMap(([x,y])=>[-y,x,0])),rho*16/3)
  if(t.order===2)close(energy(t.nodes.flatMap(([x])=>[0,x*x,0])),rho*8/5)
 }
 if(t.dim===2){
  const X=t.nodes.map(([x,y])=>[x+2,y,0])
  const axis=check(type,X,2,2*Math.PI*rho*volume*(family==='Tri'?7/3:2),{rho,thickness:3},'axisym')
  if(family==='Tri')close(axis(t.nodes.flatMap(([x])=>[0,x*x])),2*Math.PI*rho*(t.order===1?2/12+1/20:2/30+1/42))
  check('Mem'+X.length,X.map(([x,y])=>[0,x,y]),3,3*rho*volume,{rho,thickness:3})
 }
}
const bar=[[1,1,2],[4,5,2],[2.5,3,2]]
for(const n of [2,3]){
 const energy=check('Truss'+n,bar.slice(0,n),3,rho*15,{rho,area:3})
 close(energy([0,0,0,0,0,5,0,0,2.5].slice(0,3*n)),rho*15*25/3)
}
for(const props of [{},{rho:null},{rho:-1},{rho:Infinity},{rho:'1'}])
 assert.throws(()=>matrix('Tet4',types.Tet4.nodes,props),/rho/)
for(const [type,X] of [['Ground1',bar.slice(0,1)],['Spring2',bar.slice(0,2)],['Truss3',bar]])
 assert.equal(matrix(type,X,type==='Truss3'?{rho:0}:{})(Array(3*X.length).fill(1)),0)
assert.throws(()=>matrix('Shell3',types.Tri3.nodes),/Unsupported/)
assert.throws(()=>matrix('Beam2',bar.slice(0,2)),/Unsupported/)
console.log('Consistent mass, axisymmetric weighting, kinetic energy and density checks passed.')


