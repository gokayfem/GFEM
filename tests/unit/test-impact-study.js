'use strict'
const assert=require('node:assert/strict')
const impact=require('../../src/studies/impact-study')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const {model,options}=impact.example()
require('../../src/project/contract')(model,require('../../src/mesh/shapes'))
require('../../src/mechanics/elements').inspect(model,rt)
const clone=x=>JSON.parse(JSON.stringify(x))
const saved=clone({model,options})
const run=(changes={},m=model,r)=>impact.run(m,{...options,...changes},r)
const value=(out,key)=>out.curves[key].at(-1)[1]
const norm=a=>Math.hypot(...a)
const diff=(a,b)=>norm(a.map((v,j)=>v-b[j]))
const result=run()
const s=result.summary
console.log(s)
assert.deepEqual({model,options},saved)
assert.ok(s.peakForce>0&&s.peakPenetration>0&&s.peakPenetration<.1&&s.facetChanges>0)
assert.ok(s.minJ>.8&&s.minJ<.999&&s.maxEnergyError<.01)
assert.ok(s.momentumError<1e-14&&s.angularError<1e-13)
assert.ok(result.V.slice(-8).every(v=>v[2]>0))
assert.equal(value(result,'Normal contact · N'),0)
assert.ok(s.steps>options.duration/options.maxDt)
assert.equal(result.U.length,model.nodes.length)
for(const points of Object.values(result.curves)){
 assert.equal(points.at(-1)[0],options.duration)
 assert.ok(points.every(([t,y],i)=>Number.isFinite(y)&&(!i||t>points[i-1][0])))
}
const blood=run({},model,rt)
assert.ok(blood.U.every((u,i)=>diff(u,result.U[i])<1e-8))
const fine=run({maxDt:s.minDt*.5})
assert.ok(fine.summary.maxEnergyError<s.maxEnergyError)
assert.ok(Math.abs(fine.summary.impulse/s.impulse-1)<.01)
const velocity=options.velocity.map(()=>[300,40,-1000])
const flight=run({velocity,duration:1e-5})
assert.equal(flight.summary.peakForce,0)
assert.ok(flight.U.every(u=>diff(u,[.003,.0004,-.01])<1e-12))
assert.throws(()=>run({penalty:-1}),/penalty/i)
assert.throws(()=>run({friction:-1}),/friction/)
assert.throws(()=>run({friction:3}),/friction/)
const slip=run({friction:.25},model,rt),sl=slip.summary
assert.ok(sl.frictionLoss>0&&sl.facetChanges>0)
assert.ok(Math.abs(sl.frictionImpulse/sl.impulse-.25)<1e-11)
assert.ok(sl.momentumError<1e-14&&sl.angularError<1e-13&&sl.maxEnergyError<1e-4)
assert.ok(slip.V.slice(-8).reduce((s,u)=>s+u[0],0)<result.V.slice(-8).reduce((s,u)=>s+u[0],0))
assert.ok(slip.curves['Friction loss · N mm'].every(([,y],i,a)=>!i||a[i-1][1]<=y))
const slow=options.velocity.map(([x,y,z])=>[x/180,y,z])
const stick=run({friction:1,velocity:slow}).summary
assert.ok(stick.frictionImpulse>0&&stick.frictionImpulse<.99*stick.impulse)
const loaded=clone(model)
loaded.loads=[{kind:'pressure',group:'Crown',value:.01}]
const press=run({friction:.25},loaded).summary
assert.ok(press.pressureWork>0&&press.maxEnergyError<1e-4)
assert.ok(press.momentumError<1e-14&&press.angularError<1e-13)
const refined=run({friction:.25,maxDt:5e-7},loaded).summary
assert.ok(Math.abs(refined.frictionLoss/press.frictionLoss-1)<.01)
assert.ok(refined.maxEnergyError<press.maxEnergyError)
// Pause twice during active sliding, serialize the checkpoints and require the
// entire time history and every accumulated work and balance term to match.
for(const backend of [undefined,rt]){
 const advance=changes=>run({friction:.25,...changes},loaded,backend)
 const full=advance({}),paused=advance({pauseAfter:55})
 assert.equal(paused.summary.paused,true)
 assert.equal(paused.summary.steps,55)
 assert.ok(paused.summary.frictionLoss>0&&paused.summary.pressureWork>0)
 assert.ok(value(paused,'Normal contact · N')>0)
 assert.equal(paused.summary.elapsed,full.curves['Normal contact · N'][55][0])
 const restart=clone(paused.checkpoint)
 const mid=advance({restart,pauseAfter:80})
 assert.deepEqual(restart,paused.checkpoint)
 assert.ok(mid.summary.paused&&mid.summary.steps===80)
 const resumed=advance({restart:clone(mid.checkpoint)})
 assert.deepEqual(resumed,full)
 assert.equal(resumed.summary.paused,false)
 assert.equal(resumed.summary.elapsed,options.duration)
 assert.equal(resumed.checkpoint,undefined)
 assert.throws(()=>advance({restart,pauseAfter:54}),/pauseAfter/)
 assert.throws(()=>advance({restart,friction:.26}),/revision|inputs/)
 assert.throws(()=>run({restart,friction:.25},model,backend),/revision|inputs/)
 assert.throws(()=>advance({restart:{...restart,version:9}}),/version/)
 const changed=clone(restart)
 changed.v[0][0]+=1
 assert.throws(()=>advance({restart:changed}),/checkpoint/i)
 assert.throws(()=>advance({restart:{...restart,steps:0}}),/checkpoint/i)
 assert.throws(()=>run({friction:.25,restart},loaded,backend?undefined:rt),/revision|backend/)
}
assert.throws(()=>run({pauseAfter:1.5}),/pauseAfter/)
assert.throws(()=>run({restart:null}),/checkpoint/i)
assert.throws(()=>run({master:options.slave}),/overlap|disjoint/)
assert.throws(()=>run({duration:10}),/step|budget/)
const invalid=clone(model)
invalid.elements[0].nodes.reverse()
invalid.elements[0].nodes.splice(0,2,...invalid.elements[0].nodes.slice(0,2).reverse())
assert.throws(()=>run({},invalid),/Jacobian|inverted/)
// Follower pressure on a face with changing area and direction.
// With one drift, final momentum equals the trapezoidal force integral exactly.
const tetra={nodes:[[0,0,0],[2,0,0],[0,2,0],[0,0,2]],elements:[{type:'Tet4',nodes:[0,1,2,3]}],
 props:model.props,groups:{Bottom:[[0,1,2]]},loads:[{kind:'pressure',group:'Bottom',value:.1}]}
const dt=1e-7
const v=[[0,0,0],[1e4,0,0],[0,0,2e4],[0,0,0]]
const p=impact.run(tetra,{duration:dt,maxDt:dt,velocity:v})
assert.equal(p.summary.steps,1)
const m=2**3/24*model.props.rho
const momentum=[0,1,2].map(j=>p.V.reduce((a,w,i)=>a+m*(w[j]-v[i][j]),0))
const target=[0,-.1*(2+1e4*dt)*2e4*dt*dt/4,.1*(2+(2+1e4*dt))*dt/2]
assert.ok(diff(momentum,target)<1e-17)
// Pressure work equals average force times centroid displacement.
const work=target[2]*(2e4/3+.5*dt*.1*2/(3*m))
assert.ok(Math.abs(p.summary.pressureWork-work)<1e-15)
console.log('Explicit impact, refinement, conservation, free flight, follower pressure, input and Blood parity checks passed.')
