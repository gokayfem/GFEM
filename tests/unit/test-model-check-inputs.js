'use strict'
const assert=require('node:assert/strict')
const {solve,inspect,types}=require('../../src/mechanics/elements')
const example=require('../../src/models/element-examples')
const advanced=require('../../src/models/advanced-examples')
const issues=m=>inspect(m).issues.map(q=>{assert.equal(q.severity,'warning',q.message);return q.message})
const has=(m,re)=>issues(m).some(s=>re.test(s))
const beam=props=>({nodes:[[0,0,0],[100,0,0]],elements:[{type:'Beam2',nodes:[0,1]}],props:{E:2e5,...props},
 supports:[{nodes:[0],values:[0,0,0,0,0,0]}],loads:[{kind:'nodal',nodes:[1],vector:[0,-100,0]}]})

// Shipped presets and harmless legacy defaults stay quiet.
for(const name of [...Object.keys(types),'Mixed'])
 assert(!inspect(example(name)).issues.some(q=>/no effect|axisym|repeats node/.test(q.message)),name)
for(const [name,m] of Object.entries(advanced))
 assert(!inspect(m).issues.some(q=>/no effect|Obstacle|repeats node/.test(q.message)),name)
const brick=example('Hex8')
assert.deepEqual(issues({...brick,props:{...brick.props,thickness:1,eigen:0,rho:7.8e-9}}),[])
assert.deepEqual(issues({...brick,materials:{A:{E:70000,nu:.3,thickness:1}},elements:brick.elements.map(e=>({...e,material:'A'}))}),[])
assert.deepEqual(issues(beam({nu:.3,thickness:1,area:100})),[])

// Unused inherited section data warns but still solves.
assert(has(beam({area:5000}),/model\.props\.area has no effect on Beam2.*width and height/))
assert(has(beam({k:50}),/model\.props\.k has no effect/))
const named=beam({})
named.materials={A:{area:5000}}
named.elements[0].material='A'
assert(has(named,/model\.materials\.A\.area has no effect on Beam2/))
assert(solve(named).U[1][1]<0)
// One user of a shared default is enough.
const braced=beam({area:5000})
braced.elements.push({type:'Truss2',nodes:[0,1]})
assert.deepEqual(issues(braced),[])

assert(has({...beam({}),mode:'axisym'},/axisym but no element is planar/))
assert(!has(example('Quad4','axisym'),/no element is planar/))

// Repeated explicit node IDs in one load.
const twice=beam({})
twice.loads[0].nodes=[1,1]
assert(has(twice,/Load 1 repeats node 2\. Each node receives the load once/))
assert.equal(solve(twice).f[1][1],-100)
const grouped={...brick,loads:[{kind:'nodal',group:'Tip',vector:[1,0,0]}]}
assert(!has(grouped,/repeats node/))

// Obstacle orientation.
const ring=z=>[[0,0,z],[10,0,z],[10,10,z],[0,10,z]]
const block=(group,z,n,more={})=>({nodes:[...ring(0),...ring(10)],elements:[{type:'Hex8',nodes:[0,1,2,3,4,5,6,7]}],
 props:{E:1000,nu:0},groups:{B:[[0,3,2,1]],T:[[4,5,6,7]],Both:[[0,3,2,1],[4,5,6,7]]},
 supports:[{group:group==='T'?'B':'T',values:[0,0,0]}],loads:[],
 obstacles:[{kind:'plane',group,origin:[0,0,z],normal:[0,0,n],penalty:1000}],steps:{factors:[1]},...more})
assert.deepEqual(issues(block('B',0,1)),[])
assert.deepEqual(issues(block('T',12,-1)),[]) // ceiling above the part
assert(has(block('B',0,-1),/normal pointing out of the part/))
assert(has(block('T',12,1),/normal pointing out of the part/))
assert(has(block('T',12,1,{contact:{method:'hard'}}),/normal pointing out of the part/))
assert(has(block('Both',-1,1),/faces turned away/))
const side=block('B',0,1)
side.obstacles[0].normal=[1,0,0]
assert(has(side,/tangent/))
const pin=z=>block('B',0,1,{obstacles:[{kind:'pin',group:'B',origin:[5,5,z],axis:[0,1,0],radius:4,penalty:1000}]})
assert.deepEqual(issues(pin(-5)),[])
assert(has(pin(5),/pin axis/))
for(const [name,t] of Object.entries(types))if(t.dim===3){
 const m=example(name)
 m.steps={factors:[1]}
 m.obstacles=[{kind:'plane',group:'Tip',origin:[120,0,0],normal:[-1,0,0],penalty:1000}]
 assert(!has(m,/Obstacle/),name)
 m.obstacles[0].normal=[1,0,0]
 assert(has(m,/pointing out of the part/),name)
}

// Interface direction on separated nodes.
const link=(dir,law={interface:{kind:'gap',clearance:0}})=>({nodes:[[0,0,0],[1,0,0]],
 elements:[{type:'Spring2',nodes:[0,1],props:{k:100,dir,...law}},{type:'Ground1',nodes:[1],props:{k:1}}],
 supports:[{nodes:[0],values:[0,0,0]},{nodes:[1],values:[null,0,0]}],
 loads:[{kind:'nodal',nodes:[1],vector:[-10]}],steps:{factors:[1]}})
assert(Math.abs(solve(link([2,0,0])).U[1][0]+10/101)<1e-12)
for(const check of [solve,inspect])assert.throws(()=>check(link([-1,0,0])),/dir opposes/)
assert(Math.abs(solve(link([-1,0,0],{})).U[1][0]+10/101)<1e-12)
console.log('Model check flags unused defaults, ignored axisymmetry, repeated load nodes and reversed contact.')
