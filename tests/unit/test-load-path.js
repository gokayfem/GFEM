'use strict'
const assert=require('node:assert/strict')
const createLoadPath=require('../../src/mechanics/load-path')
const solve=require('../../src/mechanics/elements').solve
const close=(x,y,tol=1e-10)=>assert(Math.abs(x-y)<tol,x+' != '+y)

// The assembled vector also contains gravity [4,-1]. Two independent
// patterns share a DOF, and one pattern has repeated entries.
const patterns=[[[0,2],[0,1]],[[0,-1],[1,5]],[[1,3]]]
const factors=[0,2,-1],paths=[[1,0,-1],null,[2,-3,0]]
const ctx={m:{loads:[{},{},{}],steps:{factors,loadFactors:paths}},n:2,f:Float64Array.of(6,7)}
const at=createLoadPath(ctx,patterns)
assert.deepEqual(at(0),Float64Array.of(3,6))
assert.deepEqual(at(1),Float64Array.of(6,-1))
assert.deepEqual(at(2),Float64Array.of(-6,-4))
at(1).fill(0)
assert.deepEqual(at(1),Float64Array.of(6,-1))
assert.deepEqual(ctx.f,Float64Array.of(6,7))
assert.throws(()=>at(3),/loadFactors/)
for(const loadFactors of [null,{},[],[null,null],[[1],null,null],[1,null,null],
 [[1,0,Infinity],null,null],[[1,,0],null,null],[[1,null,0],null,null]]){
 assert.throws(()=>createLoadPath({...ctx,m:{...ctx.m,steps:{factors,loadFactors}}},patterns),/loadFactors/)
}
assert.throws(()=>createLoadPath(ctx,[[[2,1]],[],[]]),/loadFactors/)
assert.throws(()=>createLoadPath(ctx,[Array(1000001),[],[]]),/limit/)
assert.throws(()=>createLoadPath({...ctx,f:Float64Array.of(1e308,0)},patterns)(1),/non-finite/)

// k=8, free mass=2. The two tip loads sum to a constant 8 N despite
// changing sign separately. The common factor vanishes at frame zero.
const truss={
 nodes:[[0,0,0],[1,0,0]],elements:[{type:'Truss2',nodes:[0,1],props:{E:8,area:1,rho:6}}],
 supports:[{nodes:[0],values:[0,0,0]},{nodes:[1],values:[null,0,0]}],
 loads:[4,-2].map(x=>({kind:'nodal',nodes:[1],vector:[x,0,0]}))
}
const dt=.002,ramp=Array.from({length:501},(_,j)=>j/125)
const dynamic=solve({...truss,transient:{dt,factors:ramp,loadFactors:[ramp.map(x=>2+x/2),null]}})
for(const {time,U,A} of dynamic.transient.frames){
 close(U[1][0],1-Math.cos(2*time),3e-6)
 close(A[1][0],4*Math.cos(2*time),12e-6)
}
close(dynamic.f[1][0],8)
assert(dynamic.transient.maxEnergyResidual<1e-10)
// A time-varying total force must enter both the solve and external work.
const pulse=[0,1,1,0,-1,0],common=[1,0,-2,0,1,2]
const varying=solve({...truss,transient:{dt:.1,factors:common,loadFactors:[pulse,null]}})
const reference=solve({...truss,transient:{dt:.1,factors:pulse.map((x,j)=>2*x-common[j])}})
varying.transient.frames.forEach(({U,R,work},j)=>{
 const frame=reference.transient.frames[j]
 close(U[1][0],frame.U[1][0])
 close(R[0][0],frame.R[0][0])
 close(work,frame.work)
})
const steps={factors:[0,0,0],loadFactors:[[1,0,-1],[0,1,-2]]}
const result=solve({...truss,steps})
result.steps.frames.forEach(({U,R},j)=>{
 const applied=[4,-2,0][j]
 close(U[1][0],applied/8)
 close(R[0][0],-applied)
})
// An increment-limited constitutive test forces bisection of the applied
// load alone. Save after a nonzero load and reverse across the restart.
function limited(path,restart){
 const steps={factors:path.map(()=>0),loadFactors:[path],maxIterations:1}
 if(restart)steps.restart=restart
 const response=([x],old)=>{
  const [prev,distance]=old??[0,0],dx=Math.abs(x-prev)
  if(dx>.26)throw Error('increment too large')
  return {history:[x,distance+dx],k:[1],force:[x],output:{energy:x*x/2,samples:[]}}
 }
 const ctx={m:{steps,loads:[{}]},n:1,d:Float64Array.of(0),f:Float64Array.of(1),
  fixed:[false],index:[[0]],cells:[{h:[0],local:{response}}],expand:v=>[[v[0]]],
  build:()=>({info:{method:'unit'},solve:r=>r.slice()})}
 ctx.loadAt=createLoadPath(ctx,[[[0,1]]])
 return require('../../src/solver/nonlinear')(ctx).steps
}
const full=limited([1,-1])
assert.deepEqual(full.frames.map(r=>r.substeps),[4,8])
assert.deepEqual(full.checkpoint.history,[[-1,3]])
const saved=JSON.parse(JSON.stringify(limited([1]).checkpoint))
const resumed=limited([-1],saved)
assert.deepEqual(resumed.checkpoint,full.checkpoint)
assert.deepEqual(resumed.frames[0],full.frames[1])
console.log('Independent load histories passed gravity, overlap, validation, forced oscillator, reversal, cutback and restart checks.')
