'use strict'
const assert=require('node:assert/strict')
const thermal=require('../../src/studies/thermal-study')
const lib=require('../../src/mechanics/elements'),example=require('../../src/models/element-examples')
const near=(x,y,tol=1e-8)=>assert(Number.isFinite(x)&&Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' != '+y)
const run=thermal.run
const {model,options}=thermal.example()
const original=structuredClone({model,options})
const result=run(model,options)
assert.deepEqual({model,options},original)
assert.equal(result.U.length,model.nodes.length)
assert.equal(result.history.length,options.steps)
assert.equal(result.curves['Volume mean · °C'].length,options.steps+1)
assert(result.history.every(r=>Math.abs(r.errorW)<1e-8))
const root={group:'Root',temperature:20},tip={group:'Tip',flux:1e5}
const steady={k:100,boundaries:[root,tip]}
// Linear patch on each standard 3D family including curved-trace interpolation.
// ΔT = 100 kW/m² × 0.12 m / (100 W/m/K) and Q = 96 W.
const types=Object.keys(lib.types).filter(k=>lib.types[k].dim===3)
for(const type of types){
 const m=example(type),r=run(m,steady)
 r.temperature.forEach((x,i)=>near(x,20+m.nodes[i][0]))
 near(r.history[0].temperatureW,-96)
 near(r.history[0].surfaceW,96)
 near(r.summary['Volume · mm³'],115200)
 // Insulated uniform field stays uniform for both capacity matrices.
 for(const capacity of ['lumped','consistent']){
  const uniform=run(m,{k:100,rho:2.7e-9,cp:900,initial:47,dt:1,steps:2,capacity})
  uniform.temperature.forEach(x=>near(x,47))
 }
}
// Two conducting slabs in series. Left 60 mm at k=100 and right 60 mm at k=50.
const slab=structuredClone(model)
slab.materials={Right:{}}
slab.elements.slice(2).forEach(e=>e.material='Right')
const series=run(slab,{...steady,materials:{Right:{k:50}}})
near(series.summary['Maximum · °C'],200)
const conv=run(model,{k:100,boundaries:[root,{group:'Tip',h:500,ambient:180}]})
near(conv.summary['Maximum · °C'],80)
near(conv.history[0].surfaceW,48)
// Test radiation against the uniform-face fourth-power balance.
const rad=run(model,{k:100,boundaries:[root,{group:'Tip',emissivity:.8,ambient:500}]})
const Ts=rad.summary['Maximum · °C']
near(100*(Ts-20)/.12,.8*5.670374419e-8*(773.15**4-(Ts+273.15)**4),1e-7)
// k(T)=100+T on the entire bar. Midpoint k per cell integrates this linear law exactly.
const variable=run(model,{k:[[0,100],[150,250]],boundaries:[root,tip]})
const t=variable.summary['Maximum · °C']
near(100*(t-20)+(t*t-400)/2,1e5*.12,1e-7)
// Uniform cube, identical film on all faces. Symmetry reduces the step
// to a scalar capacity and convection equation with no conduction gradient.
const shape=lib.types.Hex8
const cube={nodes:shape.nodes.map(x=>x.map(v=>v*5)),elements:[{type:'Hex8',nodes:[0,1,2,3,4,5,6,7]}],groups:{All:shape.faceNodes}}
const cold={k:10,cp:1000,rho:1e-9,initial:100,steps:2,dt:5,boundaries:[{group:'All',h:100,ambient:[20,30]}]}
let target=100
for(const ambient of [20,30])target=(target+.3*ambient)/1.3
run(cube,cold).temperature.forEach(x=>near(x,target))
// A fresh operator each step must agree with reuse under changing loads,
// including a nonlinear material embedded in an otherwise linear bar.
for(const capacity of ['lumped','consistent'])for(const variable of [false,true]){
 const boundaries=[{group:'Root',temperature:[37,60,45]},{group:'Tip',flux:[0,10000,-3000]},
  {group:'Tip',h:100,ambient:[24,48,15]}]
 const materials=variable?{Right:{k:[[0,80],[100,120]],cp:[[0,750],[100,900]]}}:{}
 if(variable)boundaries.push({group:'Tip',emissivity:.6,ambient:[230,190,205]})
 const o={...options,capacity,couple:false,steps:3,boundaries,materials}
 const full=run(slab,o)
 let initial=o.initial
 for(let i=0;i<o.steps;i++){
  const single=boundaries.map(b=>Object.fromEntries(Object.entries(b).map(([k,v])=>[k,Array.isArray(v)?v[i]:v])))
  const step=run(slab,{...o,initial,steps:1,boundaries:single})
  assert.deepEqual({...step.history[0],time:(i+1)*o.dt},full.history[i])
  initial=step.temperature
 }
 assert.deepEqual(initial,full.temperature)
}
const heat=run(cube,{...cold,initial:0,steps:1,dt:1,cp:[[0,1000],[10,2000],[30,2000]],boundaries:[{group:'All',flux:35000/.6}]})
// 35 J = 0.001 kg × (10 K × 1500 + 10 K × 2000) J/kg.
heat.temperature.forEach(x=>near(x,20,1e-7))
// Deliberately coarse mesh with a sudden end-temperature change.
const sudden={k:10,cp:900,dt:1,steps:1,boundaries:[{group:'Root',temperature:120}]}
const consistent=run(model,{...sudden,capacity:'consistent'}),lumped=run(model,sudden)
assert(Math.min(...consistent.temperature)<0)
assert(consistent.summary['Boundary envelope excursion · K']>20)
for(const flux of [0,[0,0],[0,1]]){
 const b={...sudden,steps:2,capacity:'consistent'}
 const r=run(model,{...b,boundaries:[...b.boundaries,{group:'Tip',flux}]})
 const key='Boundary envelope excursion · K'
 if(flux[1])assert.equal(r.summary[key],undefined)
 else near(r.summary[key],run(model,b).summary[key])
}
assert.equal(lumped.summary['Boundary envelope excursion · K'],0)
assert(lumped.temperature.every(t=>t>=20&&t<=120))
near(consistent.history[0].temperatureW,consistent.history[0].storageW)
near(lumped.history[0].temperatureW,lumped.history[0].storageW)
// Uniform heating with free lateral expansion. Use symmetry restraints at
// the three coordinate minima.
const supported=structuredClone(model)
supported.supports=[0,1,2].map((d)=>({
 nodes:supported.nodes.flatMap((x,j)=>x[d]===[0,-20,-12][d]?[j]:[]),
 values:[0,1,2].map(k=>d===k?0:null)
}))
const co={k:1,reference:20,alpha:10,couple:true,boundaries:[{group:'Root',temperature:120}]}
const free=run(supported,co)
free.U.forEach((v,i)=>v.forEach((x,j)=>near(x,(supported.nodes[i][j]-[0,-20,-12][j])*.001)))
near(free.summary['Strain energy · N·mm'],0,1e-7)
const later=structuredClone(model)
later.props.eigen=.0002
later.loads=[{kind:'force',group:'Tip',vector:[500,0,0]}]
const transferred=thermal.transfer(later,co,run(model,steady).temperature)
transferred.elements.forEach((e,i)=>near(e.props.eigen,.0002+10e-6*(15+i*30)))
assert.deepEqual(transferred.loads,later.loads)
assert.deepEqual(transferred.supports,later.supports)
assert(!later.elements[0].props)
lib.solve(transferred)
for(const [m,o,error] of [
 [model,{k:1},/steady component/],
 [model,{...steady,k:-1},/positive/],
 [model,{...steady,k:[[30,1],[10,2]]},/increasing/],
 [model,{...steady,dt:1},/dt/],
 [model,{...steady,capacity:'other'},/Capacity/],
 [model,{...steady,boundaries:[root,{...root,temperature:30}]},/Conflicting/],
 [model,{...steady,boundaries:[root,{group:'Tip',emissivity:2,ambient:20}]},/Emissivity/],
 [model,{...steady,boundaries:[root,{group:'Missing',flux:1}]},/Unknown/],
 [model,{...steady,boundaries:[{...root,temperature:-300}]},/Invalid/],
 [model,{...steady,boundaries:[{...root,temperature:[20,30]}]},/history length/],
 [model,{...steady,couple:true},/alpha/],
 [example('Quad4'),steady,/3D continuum/]
])assert.throws(()=>run(m,o),error)
console.log('Thermal study passed: '+types.length+' solid types, flux, convection, radiation, variable k and cp, coarse-step undershoot, histories, energy and one-way coupling.')
