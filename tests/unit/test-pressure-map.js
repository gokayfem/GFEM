'use strict'
const assert=require('node:assert/strict')
const {compile,example}=require('../../src/project/pressure-map')
const {solve}=require('../../src/mechanics/elements')
const make=require('../../src/models/element-examples')
function close(a,b){
 assert.equal(a.length,b.length)
 b.forEach((v,j)=>assert(Math.abs(a[j]-v)<1e-7, a[j]+' != '+v))
}
function wrench(X,f){
 const sum=[0,0,0,0,0,0]
 X.forEach(([x,y,z],i)=>{
  const [a,b,c]=f[i]
  ;[a,b,c,y*c-z*b,z*a-x*c,x*b-y*a].forEach((v,j)=>sum[j]+=v)
 })
 return sum
}
const {model,options:{pressureMaps:maps}}=example()
const before=structuredClone({model,maps})
const loaded=compile(model,maps)
assert.deepEqual({model,maps},before)
assert.notEqual(loaded.nodes[0],model.nodes[0])
const result=solve(loaded)
close(wrench(model.nodes,result.f),[-960,0,0,0,-3840,6400])
close(wrench(model.nodes,result.R),[960,0,0,0,3840,-6400])
for(const {nodes:[id],vector} of loaded.loads){
 const [,y,z]=model.nodes[id]
 close(vector,[-240*(1+y/60+z/36+y*z/4320),0,0])
}
const combined={...model,loads:[{kind:'nodal',nodes:[16],vector:[0,0,10]}]}
close(wrench(model.nodes,solve(compile(combined,maps)).f),[-960,0,10,-200,-5040,6400])

// Reverse user order. The cell still determines the outward direction.
for(const type of ['Tet4','Wedge6','Hex8']){
 const m=make(type)
 m.groups.Tip.forEach(f=>f.reverse())
 const ids=[...new Set(m.groups.Tip.flat())]
 m.nodes[ids[0]][0]+=3
 const values=ids.map(id=>[id,2+m.nodes[id][1]/10])
 m.loads=[]
 const out=compile(m,[{group:'Tip',values}])
 assert.equal(out.loads.length,ids.length)
 m.loads=[{kind:'pressure',group:'Tip',value:1,linear:[2,0,.1,0]}]
 close(solve(out).f.flat(),solve(m).f.flat())
}
const [{values}]=maps
const bad=(v,re)=>assert.throws(()=>compile(model,[{group:'Tip',values:v}]),re)
bad(values.slice(1),/missing/)
bad([...values,values[0]],/duplicate node/)
bad([...values,[0,1]],/outside/)
bad([[16,NaN]],/finite/)
bad([['16',1]],/node ID/)
assert.throws(()=>compile(model,[...maps,...maps]),/duplicate face/)
assert.throws(()=>compile(model,[{group:'unknown',values}]),/unknown/)
assert.throws(()=>compile({...model,groups:{...model.groups,Tip:[[1,2,5,6]]}},maps),/exterior/)
for(const type of ['Hex20','Tet10','Quad4'])assert.throws(()=>compile(make(type),maps),/first-order/)
for(const key of ['modal','steps','transient'])assert.throws(()=>compile({...model,[key]:{}},maps),/static/)
console.log('Pressure maps passed force, moment, reaction, interpolation and validation checks.')
