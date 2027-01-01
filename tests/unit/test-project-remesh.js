'use strict'
const assert=require('node:assert/strict')
const P=require('../../src/project/project'),R=require('../../src/project/project-remesh'),F=require('../../src/mesh/mesh-tools')
const coarse=require('../../examples/lug.json'),fine=require('../../examples/lug-fine.json')
const p=P.empty(),id=P.addModel(p,coarse)
const cid=P.capture(p,id,'Rated load')
p.cases[0].loads[0].value=35
p.parts[0].model.materials.Steel.E=195000
const prior=structuredClone(p),snapshot=structuredClone(fine)
const {project:next,report}=R.plan(p,id,fine)
assert(report.every(x=>typeof x==='string')&&report.join().includes('samples'))
assert.deepEqual(p,prior);assert.deepEqual(fine,snapshot)
const result=P.resolve(next,id)
assert.equal(result.study.loadcase,cid)
assert.equal(result.model.loads[0].value,35)
assert.equal(result.model.materials.Steel.E,195000)
assert.deepEqual(result.model.nodes,fine.nodes)
assert.deepEqual(result.model.groups,fine.groups)
assert.notEqual(P.stamp(p,id),P.stamp(next,id))
assert.deepEqual(R.plan(next,id,coarse).project,p)
assert.equal(JSON.stringify(P.parse(JSON.stringify(next))),JSON.stringify(next))
const cfg={name:'Joint',boxes:[
 {id:'A',min:[0,0,0],max:[10,10,10]},{id:'B',min:[10,0,0],max:[20,10,10]}
],size:5}
const doc=P.empty(),base=F.create(cfg),ref={...cfg,size:2.5}
base.supports.push({group:'A_Xmin',values:[0,0,0]})
base.loads.push({kind:'pressure',group:'B_Xmax',value:2})
const sid=P.addModel(doc,base,'structural',{},cfg)
const t=P.addStudy(doc,doc.parts[0].id,'thermal','Heating',{k:40,alpha:12,initial:20,
 boundaries:[{group:'A_Xmin',temperature:30},{group:'B_Xmax',temperature:100}]})
doc.studies[0].temperature=t
const refined=F.create(ref),d=R.plan(doc,t,refined,ref).project
assert.deepEqual(d.parts[0].geometry,ref)
assert.deepEqual(d.studies,doc.studies)
assert.equal(P.execute(d,sid).U.length,refined.nodes.length)
assert.equal(P.execute(d,t).temperature.length,refined.nodes.length)
function deny(change,error){
 const c=structuredClone(doc),b=structuredClone(refined)
 change(c.parts[0].model,c,b)
 const before=structuredClone(c)
 assert.throws(()=>R.plan(c,sid,b,ref),error)
 assert.deepEqual(c,before)
}
deny(m=>m.loads=[{nodes:[0],kind:'nodal',vector:[1,0,0]}],/named/)
deny((m,c)=>{P.capture(c,sid,'Other');c.cases[0].supports=[{nodes:[0],values:[0,0,0]}]},/named/)
deny(m=>m.materials.A.plastic={yield:100,H:10},/law/)
deny(m=>m.steps={factors:[1]},/steps/)
deny((m,c)=>c.studies[1].options.initial=m.nodes.map(()=>20),/Indexed/)
deny((m,c)=>c.studies[1].options.boundaries[0].group='Missing',/Missing thermal/)
deny((m,c)=>P.addStudy(c,c.parts[0].id,'impact'),/analysis type/)
deny((m,c,b)=>b.nodes[0][0]+=.01,/does not reproduce/)
deny((m,c,b)=>b.elements[0].props={E:1000},/overrides/)
const altered=structuredClone(ref)
altered.boxes[1].max[0]+=.001
assert.throws(()=>R.plan(doc,sid,F.create(altered),altered),/dimensions/)
assert.throws(()=>R.plan(doc,sid,refined),/does not reproduce/)
// Two strips with exactly equal bounds, mean normal, area and centroid.
// Keep the end patches and exchange symmetric interior patches.
const strip=F.create({size:1,boxes:[{id:'Test',min:[0,0,0],max:[9,1,1]}]})
const all=strip.groups.Test_Zmax
strip.groups.Test_Zmax=[all[0],all[2],all[6],all[8]]
const other=structuredClone(strip)
other.groups.Test_Zmax=[all[0],all[3],all[5],all[8]]
const x=P.empty(),i=P.addModel(x,strip)
require('../../src/project/regions').remesh(strip,other,require('../../src/mechanics/elements').topology)
assert.throws(()=>R.plan(x,i,other),/Local geometry mismatch/)
console.log('Project remesh tests passed')

