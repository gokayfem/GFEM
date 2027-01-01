'use strict'
const assert=require('node:assert/strict')
const {solve,types}=require('../../src/mechanics/elements')
const near=(x,y,tol=1e-7)=>assert(Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' != '+y)
const plane={kind:'plane',group:'floor',origin:[0,0,-.01],normal:[0,0,1]}
function cube(){
 const t=types.Hex8
 return {nodes:t.nodes.map(p=>p.map(x=>(1+x)/2)),elements:[{type:'Hex8',nodes:[0,1,2,3,4,5,6,7]}],
  props:{E:100,nu:0},groups:{floor:[t.faceNodes[0]],top:[t.faceNodes[5]]},
  supports:[{group:'top',values:[0,0,-.03]}],obstacles:[plane],
  contact:{method:'hard',tolerance:1e-11},steps:{factors:[.2,1,.2,0,1]}}
}
// Travel beyond the initial clearance compresses the unit patch by .02 mm.
// Its exact uniform pressure is E * .02 and stored energy is .5 * 2 * .02.
const band=solve({...cube(),solver:'band'}),sparse=solve({...cube(),solver:'sparse'})
for(const [solver,r] of [['band',band],['sparse',sparse]]){
 assert.equal(r.solver.method,solver)
 assert.equal(r.steps.method,'hard')
 near(r.energy,.02)
 near(r.results[0].contactEnergy,0)
 for(const q of r.results[0].contact){
  near(q.pressure,2)
  near(q.gap,0,1e-11)
  near(q.reaction[2],2*q.area)
 }
 for(const [j,{factor,U,R,contact:c}] of r.steps.frames.entries()){
  const closed=factor===1,load=closed?2:0
  near(c.reaction[2],load)
  near(c.activeArea,closed?1:0)
  near(c.faceMean[0].value,load)
  near(c.maxPressure,load)
  near(c.gapError,0,1e-11)
  near(R.reduce((s,v)=>s+v[2],0),-load)
  near(U[0][2],closed?-.01:-.03*factor)
  for(const [i,row] of U.entries())row.forEach((x,k)=>near(x,band.steps.frames[j].U[i][k],1e-10))
 }
 assert.equal(r.steps.frames[0].contact.candidates,0)
 assert(r.steps.frames[2].contact.candidates>0)
}

// All DOFs fixed: free clearance and touching are admissible, penetration
// cannot be corrected by any normal force.
const fixed=z=>[...cube().supports,{group:'floor',values:[0,0,z]}]
for(const z of [0,-.01]){
 const r=solve({...cube(),supports:fixed(z)})
 for(const q of r.results[0].contact){
  near(q.pressure,0)
  near(q.gap,.01+z)
 }
}
assert.throws(()=>solve({...cube(),supports:fixed(-.03)}),/penetration.*\(-4\)/)
assert.throws(()=>solve({...cube(),supports:[]}),/Singular stiffness/)
assert.throws(()=>solve({...cube(),contact:{method:'hard',maxSweeps:1}}),/sweep limit.*\(-5\)/)

// A flat chord has nodes on a cylinder. Nominal clearance is evaluated
// at the bore radius, not at quadrature points inside the cylinder.
const boreRadius=Math.hypot(.5,1)
const pin={kind:'pin',group:'floor',axis:[0,1,0],origin:[.5,0,-1],boreRadius,radius:boreRadius-.05}
const bore=solve({...cube(),obstacles:[pin],steps:{factors:[0]}})
for(const q of bore.results[0].contact)near(q.gap,.05)
for(const radius of [0,-1,1,NaN,Infinity])
 assert.throws(()=>solve({...cube(),obstacles:[{...pin,boreRadius:radius}]}),/bore|finite/i)
assert.throws(()=>solve({...cube(),obstacles:[{...plane,boreRadius}]}),/boreRadius/)

// Small tangential motion sticks. Larger motion reaches the Coulomb
// bound, opposing incremental slip, then loses all traction on lift-off.
function slide(x,factors){
 const m=cube()
 m.contact.friction=.2
 m.supports[0].values[0]=x
 m.steps.factors=factors
 return solve(m)
}
const stick=slide(.00001,[1])
near(stick.steps.frames[0].contact.stickingArea,1)
for(const p of stick.results[0].contact){
 assert.equal(p.status,'stick')
 near(Math.hypot(...p.slip),0,1e-11)
}
const sliding=slide(.04,[1])
const c=sliding.steps.frames[0].contact
near(c.slidingArea,1)
near(c.friction[0],-.4)
let loss=0
for(const p of sliding.results[0].contact){
 assert.equal(p.status,'slip')
 near(Math.hypot(...p.friction),.2*p.pressure*p.area)
 loss+=.2*p.pressure*p.area*Math.hypot(...p.slip)
}
assert(loss>0)
near(c.frictionWork,loss)
const released=slide(.04,[1,0]).steps.frames[1].contact
near(Math.hypot(...released.reaction),0)
near(released.frictionWork,loss)

for(const patch of [{method:'penalty'},{tolerance:0},{maxSweeps:0},{maxSweeps:1.2},
 {friction:-1},{friction:2.1},{friction:Infinity},{unknown:true}])
 assert.throws(()=>solve({...cube(),contact:{method:'hard',...patch}}),/contact|finite/i)
for(const patch of [{steps:{factors:[1],maxCuts:2}},{obstacles:[]},{transient:{dt:.1,factors:[0,1]}},
 {steps:{factors:[0,1],supportFactors:[1]}}])
 assert.throws(()=>solve({...cube(),...patch}),/contact|steps|obstacles|transient/i)
assert.throws(()=>solve({...cube(),obstacles:[{...plane,origin:[1.7e308,1.7e308,1.7e308],
 normal:[-1,-1,-1]}]}),/nonfinite|invalid gap|overflow/i)
assert.throws(()=>solve({...cube(),steps:{factors:[1e308]},
 loads:[{kind:'nodal',nodes:[1],vector:[0,0,-50]}]}),/failed|finite|overflow/i)
console.log('Hard contact patch, lift-off, solver parity, bore clearance, friction and failure checks passed.')
