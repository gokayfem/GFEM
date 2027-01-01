'use strict'
const assert=require('node:assert/strict')
const fsi=require('../../src/studies/fsi-study')
const {model,options}=fsi.example()
const before=JSON.stringify({model,options})
const run=(opt={},m=model)=>fsi.run(m,{...options,...opt})
const q=run()
assert.equal(JSON.stringify({model,options}),before)
const s=q.summary
console.log(s)
assert.ok(Math.abs(s.area-400)<1e-10)
assert.ok(s.maxEnergyError<1e-10)
assert.ok(Math.abs(s.initialEnergy-.5*400*options.length*options.pressure**2/(options.rho*options.soundSpeed**2))<1e-12)
const disp='Mean displacement · mm',pressure='Interface pressure · MPa',energy='Structure energy · N mm'
assert.ok(q.curves[energy].some(([,y])=>y>.01*s.initialEnergy))
assert.ok(q.curves[energy].some(([,y],i,a)=>i&&a[i-1][1]>y))
assert.ok(q.curves[pressure].some(([t,y])=>t>s.roundTrip&&Math.abs(y-options.pressure)>.01))
assert.ok(Math.abs(q.U[0][0]-q.curves[disp].at(-1)[1])<1e-12)
assert.ok(q.U[1].every(x=>x===0))
// Until the first reflection returns the outgoing wave imposes p = p0 - rho*c*speed.
// One uniaxial Hex8 has exact condensed mass rho_s*A*H/3 and stiffness E*A/H.
const H=20,m=H*model.props.rho/3,k=model.props.E/H,b=options.rho*options.soundSpeed/(2*m)
const w=Math.sqrt(k/m-b*b)
const piston=t=>options.pressure/k*(1-Math.exp(-b*t)*(Math.cos(w*t)+b/w*Math.sin(w*t)))
const err=cells=>{
 const dt=.2*options.length/(cells*options.soundSpeed)
 const a=run({cells,dt,steps:6*cells})
 return Math.max(...a.curves[disp].map(([t,y])=>Math.abs(y-piston(t))))/(options.pressure/k)
}
const errors=[30,60,120].map(err)
console.log('Pre-reflection amplitude-normalized errors',errors)
assert.ok(errors[2]<.002&&errors[0]>3*errors[1]&&errors[1]>3*errors[2])
const zero=run({pressure:0,steps:10})
assert.ok(zero.U.flat().every(y=>y===0)&&zero.summary.maxEnergyError===0)
// Interface pressure includes the moving half-cell inertia. Its midpoint work
// must equal the increase in structural energy, even for nonuniform face motion.
const flexible=JSON.parse(JSON.stringify(model))
flexible.props.nu=.32
flexible.supports[1]={nodes:[0],values:[0,0,0]}
const loaded=run({},flexible)
assert.ok(loaded.U[0].every(x=>x===0)&&Math.abs(loaded.U[7][0])>1e-6)
for(const {curves:c,summary:s} of [q,loaded]){
 let work=0
 for(let i=1;i<c[disp].length;i++){
  work+=s.area*.5*(c[pressure][i][1]+c[pressure][i-1][1])*(c[disp][i][1]-c[disp][i-1][1])
  assert.ok(Math.abs(work-c[energy][i][1])<1e-10*s.initialEnergy)
 }
}
const doubled=run({pressure:2*options.pressure})
assert.ok(doubled.curves[disp].every(([,d],i)=>Math.abs(d-2*q.curves[disp][i][1])<1e-12))
assert.throws(()=>run({group:'Base'}),/free|fixed|motion/)
assert.throws(()=>run({cells:1}),/cells/)
assert.throws(()=>run({rho:0}),/rho/)
assert.throws(()=>run({dt:.01}),/time|step/)
assert.throws(()=>run({}, {...model,loads:[{kind:'pressure',group:'Wetted',value:1}]}),/loads/)
for(const loads of [null,'',{kind:'pressure',value:1,group:'Wetted'},{length:0}])
 assert.throws(()=>run({steps:1},{...model,loads}),/loads/)
const omitted=structuredClone(model)
delete omitted.loads
assert.deepEqual(run({steps:1},omitted).U,run({steps:1}).U)
const velocity=q.curves['Mean normal velocity · mm/s'].map(([,v])=>v)
assert(Math.min(...velocity)<0&&Math.max(...velocity)>0)
assert.equal(s.peakSpeed,Math.max(...velocity.map(Math.abs)))
assert(Math.abs(q.V[0][0]-velocity.at(-1))<1e-9)
const crooked=JSON.parse(JSON.stringify(model))
crooked.nodes[0][0]+=.2
assert.throws(()=>run({},crooked),/planar/)
console.log('Acoustic FSI passed motion, reflection, refinement, energy, interface and input checks.')

