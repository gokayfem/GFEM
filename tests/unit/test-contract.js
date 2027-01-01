'use strict'
const assert=require('node:assert/strict')
const validate=require('../../src/project/contract')
const {types,topology}=require('../../src/mechanics/elements')
const example=require('../../src/models/element-examples')
const {readElements,demoMSH}=require('../../src/io/msh')
for(const [name,t] of Object.entries(types))
 for(const mode of t.dim===2?['stress','strain','axisym']:['stress'])validate(example(name,mode),types)
for(const name of ['lug','lug-fine','tube'])validate(require('../../examples/'+name+'.json'),types)
validate(example('Mixed'),types)
validate(readElements(demoMSH),types)
for(const solver of ['auto','band','sparse'])validate({...example('Hex8'),solver},types)
function bad(change,path){
 const m=example('Hex8')
 change(m)
 assert.throws(()=>validate(m,types),e=>e.message.includes(path),path)
}
bad(m=>m.props.law='j2','props.law')
bad(m=>m.constraints=[{kind:'tie',nodes:[0,1]}],'constraints')
bad(m=>m.dynamic={dt:.01,steps:2},'dynamic')
bad(m=>m.solver='implicit','solver')
bad(m=>m.materials={Steel:{density:1}},'materials.Steel.density')
bad(m=>m.elements[0].props={yieldStress:20},'elements[0].props.yieldStress')
bad(m=>m.elements[0].contact=true,'elements[0].contact')
bad(m=>m.loads[0].time=[1],'loads[0].time')
bad(m=>m.loads[0].value=10,'loads[0].value')
bad(m=>m.supports[0].stiffness=1,'supports[0].stiffness')
for(const row of [null,[0,1],[0,NaN,0]])
 bad(m=>m.supports[0].basis=[[1,0,0],row,[0,0,1]],'supports[0].basis[1]')
bad(m=>m.props.nu=NaN,'props.nu')
bad(m=>m.props.ref=[1,2],'props.ref')
bad(m=>m.props.bbar='true','props.bbar')
for(const key of ['area','thickness','k','drill','width','shear'])
 bad(m=>m.elements[0].props={[key]:1},'elements[0].props.'+key)
const quad=example('Quad4','stress')
quad.props.bbar=true
assert.throws(()=>validate(quad,types),/model.props.bbar/)
quad.elements[0].mode='strain'
validate(quad,types)
quad.elements[1].props={bbar:true}
assert.throws(()=>validate(quad,types),/elements\[1\].props.bbar/)
quad.elements[1].props={bbar:false}
quad.materials={Steel:{bbar:true}}
quad.elements[2].material='Steel'
assert.throws(()=>validate(quad,types),/materials.Steel.bbar/)
quad.elements[2].mode='strain'
validate(quad,types)
for(const [type,props] of [['Frame2',{ref:[0,1,0]}],['Beam2',{shear:1}],['Spring2',{eigen:.01}],['Shell3',{shear:1}]]){
 const m=example(type)
 m.elements[0].props=props
 assert.throws(()=>validate(m,types),/inactive/)
}
bad(m=>m.loads[0].linear=[1,0],'loads[0].linear')
bad(m=>m.groups.Tip=[[999999]],'groups.Tip')
bad(m=>m.elements[0].nodes[3]=m.nodes.length,'elements[0].nodes[3]')
// Two Tet10 cells sharing a reversed triangular face. Revalidate edits
// on the same model, including a third owner after the pair cancels.
const tet=nodes=>({type:'Tet10',nodes})
const a=tet([0,1,2,3,4,5,6,7,8,9]),b=tet([0,2,1,10,6,5,4,11,12,13])
const mesh={nodes:Array.from({length:18},()=>[0,0,0]),elements:[a,b]}
const {cells,bounds}=topology(mesh)
assert.equal(bounds.size,6)
assert.deepEqual([...bounds.keys()].slice(0,2),['0,1,3,4,7,9','0,2,3,6,7,8'])
assert.equal(bounds.get('0,1,3,4,7,9').e,cells[0])
assert.equal(cells[1].ns,b.nodes)
b.nodes[4]=14
assert.throws(()=>topology(mesh),/Nonconforming higher-order/)
b.nodes[4]=5
assert.throws(()=>topology(mesh),/Invalid connectivity in element 2/)
b.nodes[4]=6
mesh.elements.push(tet([0,1,2,14,4,5,6,15,16,17]))
assert.throws(()=>topology(mesh),/More than two cells/)
mesh.elements[2]=tet(a.nodes.slice().reverse())
assert.throws(()=>topology(mesh),/Duplicate continuum element/)
bad(m=>m.props=JSON.parse('{"__proto__":{}}'),'props.__proto__')
console.log('Elements preflight passed for all presets, MSH and unsupported fields.')
