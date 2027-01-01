'use strict'
const assert=require('node:assert/strict')
const impact=require('../../src/studies/impact-study')
// Two slabs of Kuhn tetrahedra. The striker may be offset, tilted or finer.
function slab(n,{gap=.02,offset=0,tilt=0,speed=[0,0,-1000],fine=n,width=2*n,penalty=25}={}){
 const nodes=[],elements=[],velocity=[],groups={Target:[],Striker:[]}
 for(const s of [0,1]){
  const q=s?fine:n,h=s?width/q:2,base=nodes.length,id=(i,j,k)=>base+i+(q+1)*(j+k*(q+1))
  for(let k=0;k<=1;k++)for(let j=0;j<=q;j++)for(let i=0;i<=q;i++){
   nodes.push([h*i+s*offset,h*j+s*offset*.5,s*(2+gap)+2*k+tilt*h*i]);velocity.push(s?speed.slice():[0,0,0])
  }
  for(let j=0;j<q;j++)for(let i=0;i<q;i++){
   const a=id(i,j,0),b=id(i+1,j,0),c=id(i+1,j+1,0),d=id(i,j+1,0)
   const e=id(i,j,1),f=id(i+1,j,1),g=id(i+1,j+1,1),t=id(i,j+1,1)
   for(const pair of [[b,c],[c,d],[d,t],[t,e],[e,f],[f,b]])elements.push({type:'Tet4',nodes:[a,...pair,g]})
   if(s)groups.Striker.push([a,c,b],[a,d,c]);else groups.Target.push([e,f,g],[e,g,t])
  }
 }
 return {model:{props:{E:5,nu:.25,rho:1e-9,hyperelastic:true},nodes,elements,groups},
  options:{master:'Target',slave:'Striker',penalty,velocity,duration:.00022,maxDt:.000005}}
}
const run=({model,options},more={})=>impact.run(model,{...options,...more})
const near=(a,b,tol)=>assert.ok(Math.abs(a/b-1)<tol,a+' != '+b)

// The step count no longer grows with the number of contact nodes.
const flight=n=>run(slab(n,{gap:.1,speed:[0,0,-100]})).summary.steps
const small=flight(5),large=flight(10)
assert.ok(Math.abs(large-small)<=2&&large<300,small+' '+large)

// Reference values from the exhaustive search with the all-nodes timestep bound.
const sliding=slab(5,{offset:.7,tilt:.1,speed:[3000,1000,-1000]})
sliding.options.friction=.3
const r=run(sliding),s=r.summary
assert.ok(s.steps<300&&s.maxEnergyError<.005&&s.momentumError<1e-14)
near(s.peakForce,31.7551,.01)
near(s.peakPenetration,.0512262,.01)
near(s.impulse,3.29968e-4,.005)
near(s.frictionLoss,.194542,.005)
r.U.at(-1).forEach((u,j)=>assert.ok(Math.abs(u-[.575076,.180339,-.190058][j])<.001))

// Reversing the master order keeps the same physics away from shared edges.
const reversed=structuredClone(sliding)
reversed.model.groups.Target.reverse()
near(run(reversed).summary.impulse,s.impulse,1e-9)

// Restart during contact on the accelerated path is exact.
const paused=run(sliding,{pauseAfter:r.curves['Normal contact · N'].findIndex(([,f])=>f===s.peakForce)})
assert.ok(paused.curves['Normal contact · N'].at(-1)[1]>0)
assert.deepEqual(run(sliding,{restart:JSON.parse(JSON.stringify(paused.checkpoint))}),r)

// Many slave nodes on one master node tighten the step once contact starts.
const dense=slab(3,{gap:.002,offset:2.2,fine:6,width:.6,speed:[0,0,-500],penalty:10})
const crowded=run(dense,{duration:.00001})
const times=crowded.curves['Normal contact · N']
const first=times.findIndex(([,f])=>f>0)
assert.ok(first>1)
assert.ok(times[first+1][0]-times[first][0]<.8*(times[1][0]-times[0][0]))
assert.ok(crowded.summary.maxEnergyError<.01)

// Deep initial overlap is still detected far behind the surface.
assert.throws(()=>run(slab(5,{gap:-1,offset:.7,fine:3,width:6})),/penetration/)
console.log('Impact contact scaling, accuracy and restart checks passed.')
