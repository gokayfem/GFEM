'use strict'
const assert=require('node:assert/strict')
const {example,run}=require('../../src/studies/harmonic-study')
const lib=require('../../src/mechanics/elements')
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<=tol*Math.abs(b),a+' != '+b)

// Omitted modes contribute their static flexibility, so DC matches statics.
const {model,options}=example()
const axial=structuredClone(model)
axial.loads[0].vector=[100,0,0]
const exact=lib.solve(axial).U
let field
const dc=run(axial,{...options,axis:0,steps:20},undefined,(hz,end,get)=>{if(!hz)field=get().U})
near(dc.curves['Amplitude · mm'][0][1],exact[48][0])
exact.forEach((row,i)=>{for(let d=0;d<3;d++)assert(Math.abs(field[i][d]-row[d])<1e-8*exact[48][0])})

// Two coupled coordinates with one retained mode.
const cube={
 nodes:[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]],
 elements:[{type:'Hex8',nodes:[0,1,2,3,4,5,6,7]}],props:{E:18,nu:.3,rho:27},
 supports:[{nodes:[0,1,2,3,4,5,7],values:[0,0,0]},{nodes:[6],values:[null,null,0]}],
 loads:[{kind:'nodal',nodes:[6],vector:[-2,3,0]}]
}
const o={node:6,axis:0,count:1,start:0,end:.1,steps:4,damping:.05}
const full=run(cube,{...o,count:2}),part=run(cube,o)
near(part.curves['Amplitude · mm'][0][1],full.curves['Amplitude · mm'][0][1])
near(part.curves['Amplitude · mm'].at(-1)[1],full.curves['Amplitude · mm'].at(-1)[1],.05)
assert.throws(()=>run(cube,{...o,node:2}),/restrained/)
assert.throws(()=>run({...cube,loads:[{kind:'nodal',nodes:[2],vector:[1,0,0]}]},o),/excited/)

// A narrow resonance is resolved on a coarse grid.
const light={...options,damping:.001,steps:200}
const coarse=run(model,light),fine=run(model,{...light,start:1068,end:1070})
near(coarse.peak.amplitude,fine.peak.amplitude,1e-3)
assert.deepEqual(run(model,light).curves,coarse.curves)
const curve=coarse.curves['Amplitude · mm']
assert.equal(curve[0][0],0)
assert.equal(curve.at(-1)[0],options.end)
assert(curve.every(([hz],i)=>!i||hz>curve[i-1][0]))
const inside=coarse.frequencies.filter(f=>f<options.end).length
assert(curve.length>201&&curve.length<=201+14*inside)
for(const f of coarse.frequencies.filter(f=>f<options.end))assert(curve.some(([hz])=>Math.abs(hz-f)<1e-3*.001*f+1e-9))
const wide=run(model,{...options,end:12000,steps:10,count:6})
assert(wide.curves['Amplitude · mm'].length<=11+14*6)
assert.match(wide.warning,/last retained/)
// Very small damping and heavy damping stay finite and ordered.
for(const damping of [1e-12,2]){
 const r=run(cube,{...o,end:2,damping})
 assert(r.curves['Amplitude · mm'].every(([hz,a],i,all)=>Number.isFinite(a)&&(!i||hz>all[i-1][0])))
}
console.log('Harmonic residual correction and resonance sampling checks passed.')
