'use strict'
const assert=require('node:assert/strict')
const {example,run}=require('../../src/studies/harmonic-study')
const lib=require('../../src/mechanics/elements')
function near(a,b,tol=1e-9){assert(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b)}
// Unit brick, u_x = q xyz. Each squared gradient integrates to 1/9.
// nu=0 gives K=(E+2G)/9=4. Consistent mass = rho/27=1.
const cube={
 nodes:[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]],
 elements:[{type:'Hex8',nodes:[0,1,2,3,4,5,6,7]}],props:{E:18,nu:0,rho:27},
 supports:[{nodes:[0,1,2,3,4,5,7],values:[0,0,0]},{nodes:[6],values:[null,0,0]}],
 loads:[{kind:'nodal',nodes:[6],vector:[2,0,0]}]
}
const o={node:6,axis:0,count:1,start:0,end:2/Math.PI,steps:8,damping:.05}
const frames=[]
const r=run(cube,o,undefined,(hz,end,get)=>frames.push(get))
near(r.frequencies[0],1/Math.PI)
// The damped displacement peak lies at sqrt(1 - 2 zeta^2) times resonance.
near(r.peak.frequency,Math.sqrt(.995)/Math.PI)
near(r.peak.phase,-Math.atan2(.1*Math.sqrt(.995),.005)*180/Math.PI)
near(r.peak.amplitude,5/Math.sqrt(.9975))
near(r.U[6][0],5/Math.sqrt(.9975))
assert(frames.length>9&&frames.length<=9+14)
assert.equal(frames.length,r.curves['Amplitude · mm'].length)
for(let i=0;i<=8;i++)assert(r.curves['Amplitude · mm'].some(([hz])=>Math.abs(hz-i/2/(2*Math.PI))<1e-12))
r.curves['Amplitude · mm'].forEach(([hz,amp],i)=>{
 const w=2*Math.PI*hz,a=4-w*w,b=.2*w
 near(amp,2/Math.hypot(a,b))
 near(r.curves['Phase · °'][i][1],-Math.atan2(b,a)*180/Math.PI)
 near(frames[i]().U[6][0],amp)
})
near(run({...cube,inertia:[{node:6,mass:3}]},o).frequencies[0],1/(2*Math.PI))
const enhanced=structuredClone(cube)
enhanced.elements[0].type='Hex8I'
assert.match(run(enhanced,o).warning,/nodal inertia/)
const dyn={...o,hex8iMass:'dynamic',count:4,subspace:4,damping:0}
const response=run(enhanced,dyn)
assert.equal(response.summary['Hex8I mass'],'Dynamic')
assert.equal(response.warning,undefined)
// Eliminate the three internal shifts from (K - w² M) u = F.
// K = diag(29/8, 216/5 I), Mxx = 35/32, Mxi = (27,9,9)/8, Mii = 27 I.
for(const [hz,amp] of response.curves['Amplitude · mm']){
 const s=(2*Math.PI*hz)**2
 const stiffness=29/8-s*35/32-s*s*(27**2+2*9**2)/64/(216/5-27*s)
 near(amp,Math.abs(2/stiffness))
}
near(response.curves['Amplitude · mm'][0][1],lib.solve(enhanced).U[6][0])
assert.throws(()=>run(enhanced,{...dyn,subspace:3}),/Subspace/)
assert.throws(()=>run(enhanced,{...dyn,hex8iMass:'bad'}),/hex8iMass/)
// Full basis at DC must reproduce static equilibrium, including sign.
const pair=structuredClone(cube)
pair.supports[1].values=[null,null,0]
pair.loads[0].vector=[-2,3,0]
const staticU=lib.solve(pair).U
run(pair,{...o,count:2},undefined,(hz,end,get)=>{
 if(!hz)get().U[6].forEach((v,d)=>near(v,staticU[6][d]))
})
assert.throws(()=>run(cube,{...o,damping:0}),/resonance/)
assert.throws(()=>run(cube,{...o,node:2}),/restrained/)
assert.throws(()=>run(cube,{...o,end:0}),/start/)
assert.throws(()=>run(cube,{...o,damping:-1}),/damping/)
assert.throws(()=>run({...cube,loads:[]},o),/nonzero load/)
assert.throws(()=>run({...cube,gravity:[0,0,1]},o),/gravity/)
const {model,options}=example(),before=structuredClone(model)
const beam=run(model,options)
assert.deepEqual(model,before)
assert(Math.abs(beam.peak.frequency-beam.frequencies[0])<2)
near(beam.peak.amplitude,beam.U[48][2])
assert(beam.peak.amplitude>.6&&beam.peak.amplitude<.61)
console.log('Harmonic response passed analytical brick amplitude, phase, inertia, static field, resonance and cantilever checks.')
