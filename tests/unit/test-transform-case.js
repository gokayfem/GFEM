'use strict'
const assert=require('node:assert/strict')
const T=require('../../src/project/transform-case'),lib=require('../../src/mechanics/elements'),example=require('../../src/models/element-examples')
const near=(x,y)=>assert(Math.abs(x-y)<2e-7*Math.max(1,Math.abs(y)),x+' vs '+y)
const same=(a,b)=>b.forEach((v,i)=>near(a[i],v))
const offset=[25,-11,53],options={axis:[2,2,2],angle:120,offset}
const rotate=([x,y,z])=>[z,x,y]
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
same(T.point([1,2,3],options),[28,-10,55])
function verify(m,opts,R){
 const original=structuredClone(m),copy=T.transform(m,opts)
 assert.deepEqual(m,original)
 assert.notEqual(m.elements,copy.elements)
 const a=lib.inspect(m),b=lib.inspect(copy)
 same(b.forceN,R(a.forceN))
 const delta=cross(offset,R(a.forceN))
 same(b.momentNmm,R(a.momentNmm).map((v,i)=>v+delta[i]))
 const before=lib.solve(m),after=lib.solve(copy)
 near(before.energy,after.energy)
 for(const k of ['U','R','f'])before[k].forEach((v,i)=>same(after[k][i],R(v)))
 before.results.forEach((e,i)=>near(e.peak,after.results[i].peak))
}
for(const type of ['Tet4','Wedge6','Hex8','Pyramid5']){
 const m=example(type)
 m.props.rho=2.7e-9
 m.props.nu=.29
 m.gravity=[0,-9810,30]
 m.loads.push({kind:'pressure',group:'Tip',value:3,linear:[1,.002,.01,-.03]},
  {kind:'nodal',nodes:[16],vector:[4]},
  {kind:'force',group:'Tip',vector:[1,2,3]},
  {kind:'remote',group:'Tip',vector:[0,10,-10],moment:[100,11,44],point:[138,4,14]})
 m.supports[0].values=[.012,0,0]
 verify(m,options,rotate)
 m.supports.push({nodes:[16],values:[null,.01,null]},
  {nodes:[17],values:[.015],basis:[[.6,.8,0],[-.8,.6,0],[0,0,1]]})
 const angle=37,c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180)
 verify(m,{axis:[0,0,3],angle,offset},([x,y,z])=>[c*x-s*y,s*x+c*y,z])
}
const m=example('Hex8')
for(const patch of [{transient:{}},{equations:[]},{props:{orthotropic:[]}},{unsupported:1},example('Tet10')])
 assert.throws(()=>T.transform({...m,...patch},options),/Transform|unsupported/)
for(const patch of [{axis:[0,0,0]},{offset:[Infinity,0,0]},{angle:NaN}])
 assert.throws(()=>T.transform(m,{...options,...patch}),/Transform/)
assert.throws(()=>T.transform({...m,solver:'pcg',supports:[{group:'Root',values:[0]}]},options),/Auto/)
console.log('Rigid case copy passed resultant, energy, stress, displacement, reaction and validation checks.')
