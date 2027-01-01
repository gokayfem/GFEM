'use strict'
const assert=require('node:assert/strict')
const example=require('../../src/models/element-examples')
const {solve}=require('../../src/mechanics/elements')
const reactions=require('../../src/project/reactions')
const report=m=>reactions(m,solve(m),[1,2,3])
const near=(x,y)=>assert(Math.abs(x-y)<1e-8*Math.max(1,Math.abs(y)),x+' vs '+y)
// A retained planar editor default must never hide solid resultants.
const solid=example('Hex8')
solid.loads=[{kind:'traction',group:'Tip',vector:[1,0,0]}]
const expected=report(solid)
solid.mode='axisym'
const actual=report(solid)
assert.deepEqual(actual,expected)
assert.equal(actual.balance.axisym,false)
near(actual.balance.applied[0],960)
near(actual.balance.support[0],-960)
near(actual.balance.applied[4],-3*960)
near(actual.balance.applied[5],2*960)
actual.balance.sum.forEach(v=>near(v,0))
assert(Object.keys(actual.curves).some(k=>k.endsWith('Fx · N')))
// Axisymmetric continuum still reports the net axial force for a full ring.
const ring=example('Quad4','axisym'),axial=report(ring)
assert.equal(axial.balance.axisym,true)
assert(axial.balance.applied[1]>0)
near(axial.balance.applied[1],-axial.balance.support[1])
for(const j of [0,2,3,4,5])near(axial.balance.applied[j],0)
assert(Object.keys(axial.curves).every(k=>k.endsWith('Axial · N')))
for(const e of ring.elements)e.mode='axisym'
ring.mode='stress'
assert.deepEqual(report(ring),axial)
// A 3:4 spring direction gives a transverse support reaction at this guided node.
// The external ground force is opposite the reported element axial force.
const spring={nodes:[[4,5,6]],elements:[{type:'Ground1',nodes:[0]}],
 props:{k:100,dir:[3,4,0]},supports:[{nodes:[0],values:[null,0,0]}],
 loads:[{kind:'nodal',nodes:[0],vector:[30,0,0]}]}
const s=solve(spring)
const close=(actual,expected)=>expected.forEach((x,i)=>near(actual[i],x))
for(const [origin,moment] of [[[0,0,0],[240,-180,-10]],[[1,2,3],[120,-90,-30]]]){
 const b=reactions(spring,s,origin).balance
 close(b.ground,[-30,-40,0,...moment])
 close(b.support,[0,40,0])
 close(b.sum,Array(6).fill(0))
}
// A cohesive spring unloads with reduced stiffness. Rebuilding k*u from
// the initial card would lose history. A prescribed node also has a support.
const damaged={...spring,props:{k:100,interface:{kind:'cohesive',onset:.1,failure:.3}},
 supports:[{nodes:[0],values:[.2,0,0]}],loads:[],steps:{factors:[.5,1,.25]}}
const unload=report(damaged).balance
close(unload.ground,[-1.25,0,0,0,-3.75,3.75])
close(unload.support,[1.25,0,0])
close(unload.sum,Array(6).fill(0))
// Viscosity belongs exclusively in the inertia and damping column.
const dashpot={...spring,props:{...spring.props,viscosity:1},inertia:[{node:0,mass:.01}],
 transient:{dt:.001,factors:[0,1,1,1]}}
const dr=solve(dashpot),ledger=reactions(dashpot,dr).balance
near(ledger.ground[0],-36*dr.U[0][0])
assert(Math.abs(ledger.inertial[0])>1)
close(ledger.sum,Array(6).fill(0))
assert.deepEqual(actual.balance.ground,Array(6).fill(0))
const missing=structuredClone(s)
delete missing.results[0].resultants
assert.throws(()=>reactions(spring,missing),/Ground1/)
console.log('Reaction balance passed solids, rings, offset moments, ground springs, damage and damping.')
