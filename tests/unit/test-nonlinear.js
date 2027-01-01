'use strict'
const assert=require('node:assert/strict'),solve=require('../../src/solver/nonlinear')
function spring(steps,options={}){
 const {limit=Infinity,load=1,imposed=0,stiffness=1}=options
 const response=([x],old)=>{
  const h=old||[0,0]
  const dx=x-h[0]
  h[1]+=Math.abs(dx)
  h[0]=x
  if(Math.abs(dx)>limit)throw Error('increment too large')
  return {history:h,k:[stiffness+3*x*x],force:[stiffness*x+x**3],output:{energy:stiffness*x*x/2+x**4/4,samples:[]}}
 }
 return {m:{steps,stiffness,load,imposed},n:1,d:Float64Array.of(imposed),f:Float64Array.of(load),
  fixed:[!!imposed],index:[[0]],cells:[{h:[0],local:{response}}],expand:v=>[[v[0]]],
  build(mats){
   const k=mats.reduce((s,m)=>s+m[0],0)
   if(k<=0&&!imposed)throw Error('singular')
   return {info:{method:'toy'},solve:([r])=>Float64Array.of(r/k)}
  }}
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' vs '+b)
const run=(p,opt)=>solve(spring(p,opt)).steps
const full=run({factors:[2,-2,0]})
near(full.frames[0].U[0][0],1)
near(full.frames[1].U[0][0],-1)
near(full.frames[2].U[0][0],0)
assert(full.frames[0].backtracks>0)
near(full.checkpoint.history[0][1],4)
const restart=JSON.parse(JSON.stringify(run({factors:[2]}).checkpoint))
const saved=JSON.stringify(restart)
assert.deepEqual(run({factors:[-2,0],restart}).checkpoint,full.checkpoint)
assert.equal(JSON.stringify(restart),saved)
assert.throws(()=>run({factors:[1],restart},{load:2}),/settings changed/)
assert.throws(()=>run({factors:[1],restart,maxIterations:2}),/settings changed/)
assert.throws(()=>run({factors:[1],restart:{...restart,u:[2]}}),/checksum/)
assert.throws(()=>run({factors:[1],restart:null}),/restart/)
const mismatch=spring({factors:[1],restart})
mismatch.f[0]=3
assert.throws(()=>solve(mismatch),/equilibrium/)
const driven={imposed:1,limit:.26}
const cut=run({factors:[0,0],supportFactors:[.25,1]},driven)
assert.equal(cut.frames[1].substeps,4)
assert.equal(cut.frames[1].cuts,3)
near(cut.frames[1].R[0][0],2)
near(cut.checkpoint.history[0][1],1)
assert.throws(()=>run({factors:[1],maxCuts:0},driven),/increment too large/)
assert.throws(()=>run({factors:[0]},{stiffness:0}),/singular/)
assert.throws(()=>run({factors:[1],maxIterations:1,maxCuts:0}),/iteration limit/)
for(const p of [[],null,{}, {factors:[]},{factors:[NaN]},{factors:Array(1)},
 {factors:[1],x:0},{factors:[1],maxCuts:-1},{factors:[1],maxIterations:1.5},
 {factors:[1],supportFactors:[1,2]},{factors:[1],supportFactors:[Infinity]}])
 assert.throws(()=>run(p),/Nonlinear steps/)
const mixed=spring({factors:[2]})
mixed.cells.push({h:[0],local:{k:[2],b:[2]}})
const both=solve(mixed)
near(both.u[0],1)
assert.equal(both.cellStates[1],null)
console.log('Nonlinear continuation, line search, rollback, mixed assembly, restart and guards passed.')
