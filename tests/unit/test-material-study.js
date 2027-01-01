'use strict'
const assert=require('node:assert/strict')
const study=require('../../src/studies/material-study'),lib=require('../../src/mechanics/elements')
const near=(x,y,tol=1e-9)=>assert(Number.isFinite(x)&&Math.abs(x-y)<tol*Math.max(1,Math.abs(y)),x+' != '+y)
const {example,tabulated,run,transfer}=study
const {model,options}=example(),copy=structuredClone({model,options})
const fit=run(model,options)
near(fit.material.E,200000)
near(fit.material.plastic.yield,250)
near(fit.material.plastic.H,200000*2000/198000)
near(fit.summary['RMSE · MPa'],0)
const table=tabulated().options
const state=run(model,table)
near(state.material.E,190000)
near(state.material.nu,.3)
near(state.material.plastic.yield,230)
near(state.material.plastic.H,2000)
for(const [o,r,stress] of [[options,fit,267.5],[table,state,247.3958333333333]]){
 const m=transfer(model,o,r)
 const solution=lib.solve(m)
 for(const q of solution.results[0].samples){
  near(q[0],stress)
  for(const x of q.slice(1,6))near(x,0)
 }
 near(r.curves['Uniaxial model · MPa'].at(-1)[1],stress)
}
assert.deepEqual({model,options},copy)
// Synthetic noisy data and continuous ideal plasticity.
const noisy=options.samples.map(([x,y],i)=>[x,y+(i===0?0:i%2?.25:-.25)])
const estimate=run(model,{...options,samples:noisy})
near(estimate.material.E,200000,.01)
near(estimate.material.plastic.yield,250,.01)
assert(estimate.summary['RMSE · MPa']<.26)
const flat=run(model,{...options,samples:[[0,0],[.001,100],[.002,200],[.003,200],[.004,200]]})
near(flat.material.E,100000)
near(flat.material.plastic.yield,200)
near(flat.material.plastic.H,0)
const corner=run(model,{...table,temperature:220,rate:.1})
assert.deepEqual(corner.material,table.table.values[1][1])
const off=run(model,{...table,temperature:70,rate:.001*Math.sqrt(10)})
near(off.material.plastic.yield,250-.25*70+.25*30)
const elastic={temperature:20,rate:1,table:{temperatures:[20],rates:[1],values:[[{E:68000,nu:.31}]]}}
const named=structuredClone(model)
named.materials={Core:{E:70000,nu:.3,rho:2.7e-9,catalog:{name:'Earlier material',origin:'Synthetic',source:'test',values:[70000,.3,2.7e-9]}}}
named.elements[0].material='Core'
const newCase=transfer(named,{...options,target:'Core'},fit)
assert.equal(newCase.materials.Core.catalog,undefined)
assert.equal(named.materials.Core.catalog.name,'Earlier material')
near(newCase.materials.Core.rho/2.7e-9,1)
assert.deepEqual(newCase.props,model.props)
near(lib.solve(newCase).results[0].samples[0][0],267.5)
const applied=transfer(named,{...elastic,target:'Core'},run(named,elastic))
assert.equal(applied.materials.Core.E,68000)
assert(!applied.materials.Core.catalog)
assert.throws(()=>transfer(named,options,fit),/named target/)
assert.throws(()=>transfer(named,{...options,target:'Outside'},fit),/Unknown target/)
assert.throws(()=>transfer(model,table,fit),/changed/)
assert.throws(()=>transfer({...model,steps:{...model.steps,restart:{}}},options,fit),/restart/)
const staticModel=structuredClone(model)
delete staticModel.steps
assert.throws(()=>transfer(staticModel,options,fit),/stepped/)
const overridden=structuredClone(model)
overridden.elements[0].props={E:10000}
assert.throws(()=>transfer(overridden,options,fit),/overrides/)
for(const [o,pattern] of [
 [{...options,samples:[[.001,100],[.002,200],[.003,300],[.004,400]]},/yielding|elastic slope/],
 [{...options,samples:[[0,0],[.001,100],[.001,200],[.003,220]]},/increasing/],
 [{...options,samples:[[0,1],[.001,100],[.002,200],[.003,220]]},/zero stress/],
 [{...options,samples:[]},/samples/],
 [{...options,nu:.5},/nu/],
 [{...options,rate:0},/table/],
 [{...table,rate:0},/outside/],
 [{...table,temperature:221},/outside/],
 [{...table,temperature:NaN},/outside/],
 [{...table,table:{...table.table,rates:[.1,.1]}},/axis/],
 [{...table,table:{...table.table,values:[]}},/row/],
 [{...table,samples:[]},/either/]
])assert.throws(()=>run(model,o),pattern)
const inconsistent=structuredClone(table)
delete inconsistent.table.values[1][1].plastic
assert.throws(()=>run(model,inconsistent),/same material/)
console.log('Material study passed exact, noisy and perfect-plastic fits, table interpolation, bounds, linked coupon stress, named assignments and provenance checks.')

// One-way steady thermal field and a temperature-dependent elastic table.
// At nu=0 the axial extension under end traction is the sum of mechanical
// and free thermal extensions, independent of transverse incompatibility.
{
 const heat=require('../../src/studies/thermal-study')
 const {model:m,options:o,thermal}=study.linkedExample()
 const initial=structuredClone({m,o,thermal})
 const T=heat.run(m,thermal).temperature
 T.forEach((v,i)=>near(v,20+200*m.nodes[i][0]/120))
 const means=[45,95,145,195],expected=[67500,62500,57500,52500]
 heat.cellMeans(m,T).forEach((v,i)=>near(v,means[i]))
 const field=study.transferField(m,o,T)
 field.elements.forEach((e,i)=>near(e.props.E,expected[i]))
 const withHeat=heat.transfer(field,thermal,T)
 assert.deepEqual(withHeat,study.transferField(heat.transfer(m,thermal,T),o,T))
 assert.deepEqual({m,o,thermal},initial)
 assert(lib.solve(withHeat).U.at(-1)[0]>0)
 const zero=structuredClone(o)
 for(const p of zero.table.values.flat())p.nu=0
 const checkModel=heat.transfer(study.transferField(m,zero,T),thermal,T)
 const axial=lib.solve(checkModel)
 const travel=expected.reduce((x,E,i)=>x+30*(60/E+23e-6*(means[i]-20)),0)
 for(const i of m.groups.Tip[0])near(axial.U[i][0],travel)
 near(axial.R.reduce((x,r)=>x+r[0],0),-60*40*24)
 const named=structuredClone(m)
 named.materials={Warm:{E:90000,nu:.2}}
 named.elements[3].material='Warm'
 const one=study.transferField(named,{...o,target:'Warm'},T)
 near(one.elements.at(-1).props.E,52500)
 assert.deepEqual(one.elements.slice(0,3),m.elements.slice(0,3))
 const bad=Array.from(T)
 bad[0]=19
 assert.throws(()=>study.transferField(m,o,bad),/outside/)
 assert.throws(()=>study.transferField(m,o,T.slice(1)),/per mesh node/)
 assert.throws(()=>study.transferField(m,{...o,rate:1},T),/outside/)
 assert.throws(()=>study.transferField(m,table,T),/elastic table/)
 assert.throws(()=>study.transferField(field,o,T),/overrides/)
 assert.throws(()=>study.transferField(named,o,T),/named target/)
 const constant=new Float64Array(m.nodes.length).fill(20)
 // A steady field at the tabulated endpoint can round just outside the axis.
 const uniform=heat.run(m,{...thermal,boundaries:[{group:'Root',temperature:20}]}).temperature
 study.transferField(m,o,uniform).elements.forEach(e=>near(e.props.E,70000))
 for(const t of [20-4e-14,220+4e-13]){
  const field=Array(m.nodes.length).fill(t)
  study.transferField(m,o,field).elements.forEach(e=>near(e.props.E,t<20?70000:50000))
  assert.ok(field.every(v=>v===t))
  assert.throws(()=>study.transferField(m,{...o,temperature:t},constant),/outside/)
  field[0]=t<20?20-1e-9:220+1e-9
  assert.throws(()=>study.transferField(m,o,field),/outside/)
 }
 const single=study.transferField(m,elastic,constant)
 assert(single.elements.every(e=>e.props.E===68000))
 const high=require('../../src/models/element-examples')('Tet10')
 const highT=high.nodes.map(()=>20)
 for(const id of high.elements[0].nodes.slice(0,4))highT[id]=220
 // Corner weights are negative for the consistent quadratic volume mean.
 assert(heat.cellMeans(high,highT)[0]<20)
 assert.throws(()=>study.transferField(high,o,highT),/outside/)
 console.log('Linked thermal table passed axial extension, reaction, field domain and higher-order mean checks.')
}
