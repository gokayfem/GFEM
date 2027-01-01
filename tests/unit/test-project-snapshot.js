'use strict'
const a=require('node:assert/strict'),P=require('../../src/project/project')

const hot=P.engine('calibration').linkedExample(),p=P.empty()
const material=P.addModel(p,hot.model,'calibration',hot.options)
const part=p.parts[0].id
const temperature=P.addStudy(p,part,'thermal','Heating',hot.thermal)
const id=P.addStudy(p,part,'structural','Tension')
Object.assign(P.lookup(p.studies,id),{temperature,material})
const cases=[material,temperature,id].map(s=>P.capture(p,s,'Case '+s))
const alternate=P.capture(p,id,'Double tension')
P.lookup(p.cases,alternate).loads[0].vector[0]*=2
P.lookup(p.studies,id).loadcase=cases[2]
const other=P.addModel(p,P.example('structural').model)
P.capture(p,other,'Unrelated')
P.snapshot(p)
a.throws(()=>{p.parts[0].model.nodes[0][0]++},TypeError)
a.throws(()=>{p.studies[1].options.boundaries[0].temperature++},TypeError)
a.throws(()=>{p.cases[0].loads[0].vector[0]++},TypeError)

const labels=P.draft(p)
a.equal(labels.parts[0].model,p.parts[0].model)
a.equal(labels.studies[1].options.boundaries,p.studies[1].options.boundaries)
labels.name='Renamed project'
labels.parts[0].name='Renamed part'
labels.studies[1].name='Renamed source'
labels.cases[2]={...labels.cases[2],name:'Renamed case'}
P.lookup(labels.studies,other).options.origin=[10,0,0]
P.snapshot(labels)
a(P.sameInputs(p,labels,id))
a(!P.sameInputs(p,labels,other))
a(P.sameInputs(p,P.snapshot(structuredClone(p)),id))

// A frozen case valid on the original mesh can lose its target after a remesh.
const remeshed=P.draft(p)
const replacement=remeshed.parts[0].model=structuredClone(p.parts[0].model)
replacement.loads=[]
delete replacement.groups.Tip
a.throws(()=>P.snapshot(remeshed),/group/)
a.equal(P.validate(p),p)

const active=P.inputs(p,id)
a.deepEqual(active.parts.map(x=>x.id),[part])
a.deepEqual(active.studies.map(x=>x.id),[material,temperature,id])
a.deepEqual(active.cases.map(x=>x.id),cases)
const runner=P.runner()
function run(doc){
 const r=runner.execute(structuredClone(P.inputs(doc,id)),id)
 a.deepEqual(r,P.execute(doc,id))
 return r
}
const base=run(p)
const switched=P.draft(p)
P.lookup(switched.studies,id).loadcase=alternate
P.snapshot(switched)
a(!P.sameInputs(p,switched,id))
a(P.sameInputs(p,switched,temperature))
a.deepEqual(P.inputs(switched,id).cases.map(x=>x.id),[...cases.slice(0,2),alternate])
a.notDeepEqual(run(switched).U,base.U)
a.equal(runner.stats.reused,true)
a.deepEqual(run(p),base)

for(const source of [temperature,material]){
 const changed=structuredClone(p)
 const o=P.lookup(changed.studies,source).options
 if(source===temperature)o.boundaries[1].temperature-=20
 else o.rate=.1
 P.snapshot(changed)
 a(!P.sameInputs(p,changed,id))
 a(!P.sameInputs(p,changed,source))
 a.notDeepEqual(run(changed).U,base.U)
 const editedCase=structuredClone(p)
 P.resolve(editedCase,source).model.loads[0].vector[0]++
 a(!P.sameInputs(p,P.snapshot(editedCase),id))
}

// Direct structural studies defer topology validation to the solver.
// Exercise both load-only hits and full preparations on mutable worker data.
const direct=P.empty(),sid=P.addModel(direct,P.example('structural').model)
const reference=P.execute(direct,sid)
for(const [mutate,error] of [
 [m=>m.loads[0].group='missing',/group/],
 [m=>m.loads[0].vector[0]=NaN,/vector/],
 [m=>m.elements[0].nodes[0]=m.elements[0].nodes[1],/connectivity/],
 [m=>m.nodes[0][0]=NaN,/nodes/],
 [m=>m.elements.push(m.elements[0]),/Duplicate continuum/]
]){
 a.deepEqual(runner.execute(direct,sid),reference)
 const bad=structuredClone(direct)
 mutate(bad.parts[0].model)
 a.throws(()=>runner.execute(bad,sid),error)
 a.equal(runner.stats,null)
 a.deepEqual(runner.execute(direct,sid),reference)
 a.equal(runner.stats.reused,false)
}
const badDraft=P.draft(direct)
badDraft.parts[0].model={...direct.parts[0].model,loads:[{kind:'force',group:'absent',vector:[1]}]}
P.snapshot(direct)
P.display(direct.parts[0])
a.throws(()=>P.snapshot(badDraft),/group/)
a.throws(()=>P.snapshot(badDraft),/group/)
console.log('Project snapshots, linked study inputs and runner validation passed.')
