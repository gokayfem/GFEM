'use strict'
const assert=require('node:assert/strict')
const {session,solve}=require('../../src/mechanics/elements')
const example=require('../../src/models/element-examples')
const rt=require('../../src/models/model').getGFEM()
const calls=[]
const cache=session({call(name,...args){
 calls.push(name)
 return rt.call(name,...args)
}})
function compare(m,reused){
 const copy=structuredClone(m)
 const expected=solve(copy,rt)
 calls.length=0
 const actual=cache.solve(m)
 assert.deepEqual(actual,expected)
 assert.deepEqual(m,copy)
 if(reused===null)assert.equal(cache.stats,null)
 else{
  assert.equal(cache.stats.reused,reused)
  assert.equal(cache.stats.retained,true)
  const build={band:'gfem_prepare',sparse:'gfem_sparse_factor',pcg:'gfem_scatter'}[actual.solver.method]
  if(build)assert.equal(calls.includes(build),!reused,build)
  if(reused)assert(!calls.includes('gfem_scatter'))
 }
 return actual
}

// Change loads in place and by replacing the model. Include prescribed DOFs,
// body forces and initial strain in the same solve to catch lost RHS terms.
for(const solver of ['auto','band','sparse','pcg']){
 const m=example('Hex8')
 m.solver=solver
 m.supports[0].values[0]=.0001
 Object.assign(m.props,{rho:2.7e-9,eigen:.00003})
 m.gravity=[0,0,-9810]
 m.inertia=[{node:16,mass:.001}]
 const first=compare(m,false),snapshot=structuredClone(first)
 m.loads[0].vector[0]*=-2
 compare(m,true)
 assert.deepEqual(first,snapshot)
 for(const key of ['U','R','f','fixed'])first[key][0].fill(NaN)
 first.results[0].samples[0].fill(NaN)
 first.solver.method='changed'
 const group='Tip'
 for(const loads of [
  [],[{kind:'nodal',nodes:[0,16],vector:[3,4,5]}],
  [{kind:'pressure',group,value:1.25,linear:[1,0,.01,0]}],
  [{kind:'remote',group,vector:[1,2,3],moment:[4,5,6]}],
  [{kind:'force',group,vector:[0,0,-100]},...m.loads],[]])
  compare({...structuredClone(m),loads},true)
}

// A zero RHS must reset the PCG diagnostics without altering the prior result.
const tet={...example('Tet4'),solver:'pcg'}
const loaded=compare(tet,false)
assert.equal(compare({...tet,loads:[]},true).solver.iterations,0)
assert(loaded.solver.iterations>0)
compare(tet,true)

// Keep the very same object throughout so reference-based comparisons fail.
const m=example('Hex8')
compare(m,false)
for(const edit of [
 ()=>m.nodes[16][0]+=1,
 ()=>m.elements.reverse(),
 ()=>m.props.E*=2,
 ()=>{m.materials={A:{E:80000}};m.elements[0].material='A'},
 ()=>m.materials.A.E*=1.2,
 ()=>m.elements[0].props={nu:.25},
 ()=>m.props.eigen=.00001,
 ()=>m.supports[0].values[1]=.0002,
 ()=>m.supports.push({nodes:[16],values:[null,0,null]}),
 ()=>m.groups.Tip=m.groups.Root,
 ()=>{m.props.rho=1e-8;m.gravity=[0,-9810,0]},
 ()=>m.gravity[1]*=.5,
 ()=>m.props.rho*=2,
 ()=>m.solver='sparse',
 ()=>m.solver='band',
 ()=>m.solver='pcg'
]){
 edit()
 compare(m,false)
 compare(m,true)
}
cache.clear()
assert.equal(cache.stats,null)
compare(m,false)

// Invalid loads must still be checked on hits. A failed attempt discards
// even the last good operator, including after a failed replacement build.
for(const edit of [
 x=>x.loads[0].vector[0]=NaN,
 x=>x.loads[0].extra=1,
 x=>x.loads[0].group='missing',
 x=>x.loads=[{kind:'nodal',nodes:[0],vector:[0,0,0,1]}],
 x=>x.supports[1].values[0]=NaN,
 x=>x.supports=[],
 x=>x.elements={},
 x=>x.elements=[null],
 x=>x.elements[0].nodes[1]=x.elements[0].nodes[0],
 x=>x.props.nu=undefined
]){
 const bad=structuredClone(m)
 edit(bad)
 let error
 assert.throws(()=>solve(bad,rt),e=>{error=e;return true})
 assert.throws(()=>cache.solve(bad),{name:error.name,message:error.message})
 assert.equal(cache.stats,null)
 compare(m,false)
}

// Interleaving an excluded analysis must evict the previous static factor.
const solid=example('Hex8')
solid.props.rho=1e-6
const plane={kind:'plane',group:'Tip',origin:[121,0,0],normal:[-1,0,0]}
compare(solid,false)
for(const other of [
 {...solid,steps:{factors:[.5,1]}},
 {...solid,steps:{factors:[.5,1]},obstacles:[plane],contact:{method:'hard'}},
 {...solid,steps:{factors:[.5,1]},obstacles:[{...plane,penalty:100}]},
 {...solid,transient:{dt:.01,factors:[0,1]}},
 {...solid,modal:{count:2},loads:[]},
 {...solid,equations:[{kind:'linear',terms:[[16,0,1],[17,0,-1]],value:0}]},
 {...solid,solver:'multiplier'},
 example('Beam2')
]){
 compare(other,null)
 compare(solid,false)
}
console.log('Linear sessions match fresh solves across loads, operator edits, failed solves and analysis changes.')
