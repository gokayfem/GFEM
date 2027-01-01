'use strict'
const assert=require('node:assert/strict')
const run=require('../../src/fluids/sph'),scene=require('../../src/fluids/sph-scenes')
function near(actual,expected,tol=1e-10){
 assert(Math.abs(actual-expected)<=tol,`got ${actual}, expected ${expected} +/- ${tol}`)
}
function isolated(scheme){
 return {scheme,box:[[-1,-1,-1],[1,1,1]],spacing:.1,rho0:1000,soundSpeed:18,
  nu:0,gravity:[0,0,0],dt:.005,iterations:5,fluid:1,x:[],v:[]}
}
// Constant gravity with no interactions. Symplectic Euler is exact in
// velocity and accumulates a position error of g*T*dt/2.
function fall(scheme,n){
 const T=.1,g=-9.81,dt=T/n
 const sim=run({...isolated(scheme),x:[0,0,.5],v:[.2,0,0],gravity:[0,0,g],dt})
 for(let i=0;i<n;i++)near(sim.step(),dt)
 const a=sim.snapshot()
 near(a.time,T);near(a.v[2],g*T);near(a.x[0],.2*T)
 const error=a.x[2]-(.5+g*T*T/2)
 near(error,g*T*dt/2)
 sim.close()
 return error
}
// A wall-free 3x3x3 lattice has one fully surrounded central particle.
function cube(scheme,pitch,inward){
 const s=isolated(scheme)
 s.fluid=27
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
  for(const q of [i,j,k]){
   s.x.push(q*pitch);s.v.push(-q*inward)
  }
 }
 const sim=run(s),before=sim.snapshot()
 sim.step()
 const after=sim.snapshot()
 for(const field of [after.x,after.v]){
  for(let i=0;i<field.length;i++)near(field[i],-field[field.length-3-3*Math.floor(i/3)+i%3])
 }
 sim.close()
 return [before.rho[13],after.rho[13]]
}
function dam(scheme){
 const s={...scene('dam',8),scheme}
 const sim=run(s)
 for(let i=0;i<15;i++)sim.step()
 const resumed=run(JSON.parse(JSON.stringify(sim.save())))
 for(let i=0;sim.time<.2;i++){
  assert(i<300,'dam step size collapsed')
  const dt=sim.step()
  assert(dt>0&&dt<=s.dt)
  assert.equal(resumed.step(),dt)
 }
 assert.deepEqual(resumed.save(),sim.save())
 const a=sim.snapshot(),center=[0,0,0]
 assert.equal(a.fluid,s.fluid)
 near(a.mass,s.rho0*s.spacing**3)
 assert(a.rho.every(r=>r>0&&r<1.1*s.rho0))
 assert(a.v.every(v=>Math.abs(v)<6))
 a.x.forEach((x,i)=>{
  const j=i%3
  assert(x>=s.box[0][j]+s.spacing/2&&x<=s.box[1][j]-s.spacing/2)
  center[j]+=x/a.fluid
 })
 // The column starts at x=.20, z=.35 and spreads along the floor.
 assert(center[0]>.23&&center[0]<.35)
 assert(center[2]>.18&&center[2]<.32)
 near(center[1],s.box[1][1]/2,1e-7)
 const saved=sim.save()
 for(const key of ['x','v'])assert.deepEqual(saved[key].slice(3*s.fluid),s[key].slice(3*s.fluid))
 sim.close();resumed.close()
}
// A valid JSON number can have a spacing larger than a physical substep.
// Reject before advancing when even the requested cap cannot move the clock.
const large=run({...scene('dam',8),time:1e16})
const before=large.save()
assert.throws(()=>large.step(),/advance.*time/i)
assert.deepEqual(large.save(),before)
large.close()
// Here .005 would advance the clock, but the solver chooses a smaller dt.
const adaptive=run({...scene('dam',8),time:2**45})
assert.throws(()=>adaptive.step(),/advance.*time/i)
assert.throws(()=>adaptive.save(),/closed/)
assert.throws(()=>adaptive.snapshot(),/closed/)
for(const scheme of ['WCSPH','PBF','DFSPH']){
 near(fall(scheme,50)/fall(scheme,100),2,1e-7)
 const [initial,final]=cube(scheme,.095,0)
 assert(initial>1100&&final<initial)
 if(scheme!=='WCSPH')assert(Math.abs(final-1000)<.15*(initial-1000))
 // Below rest density only DFSPH should resist the inward velocity
 // through its divergence pass, independent of density correction.
 const [start,end]=cube(scheme,.102,.1)
 assert(start<1000&&end<1000)
 assert(scheme==='DFSPH'?Math.abs(end-start)<2:end-start>4)
 dam(scheme)
 console.log(scheme,'free fall, symmetry, compression, dam release and restart passed')
}
