'use strict'
// Document-level expectations. Deliberately does not call run, solve or inspectPreparedModel.
const assert=require('node:assert/strict')
const P=require('../../src/project/project')
const {plan}=require('../../src/project/agent-plan')
const {inspect,region}=require('../../src/project/agent-read')
const {query,compare}=require('../../src/project/agent-results')
const {create}=require('../../web/ui/assistant-review')
const near=(x,y)=>assert(Math.abs(x-y)<1e-6, x+' != '+y)
const original=P.snapshot(structuredClone(require('../../examples/bracket.gfem.json')))
const baseline=JSON.stringify(original)
const view=inspect(original,2)
assert.equal(view.study.id,2)
assert.equal(view.study.loadcase,5)
near(view.applied.contributors[0].forceN[0],150)
near(view.applied.contributors[1].areaMm2,900)
near(view.applied.contributors[1].forceN[0],-36)
near(view.applied.forceN[0],114)
near(view.applied.momentNmm[1],5100)
near(view.applied.momentNmm[2],-1710)
near(region(original,2,'Wall_Xmax').areaMm2,900)
assert.throws(()=>region(original,2,'Wrong face'))
const operations=[
 {op:'study.duplicate',name:'Trial'},
 {op:'case.combine',name:'Pressure trial',terms:[{id:3,factor:1.5},{id:4,factor:2}]}
]
const next=plan(original,2,operations)
near(inspect(next.project,next.studyId).applied.forceN[0],78)
near(inspect(next.project,2).applied.forceN[0],114)
assert.throws(()=>plan(original,2,[{op:'load.set',index:0,vector:[130,0,0]},{op:'force.add',group:'Missing',vector:[1,0,0]}]))
assert.throws(()=>plan(original,2,[{op:'force.add',group:'Wall_Zmax',vector:[1,0,0],execute:'ignored'}]))
assert.throws(()=>plan(original,2,[{op:'support.add',group:'Base_Zmin',values:[null,null,null]}]))
assert.throws(()=>plan(original,2,[{op:'run'}]))
const variant=plan(original,2,[{op:'case.capture',name:'Copy'},{op:'load.set',index:0,vector:[50,0,0]}])
near(inspect(variant.project,2).applied.forceN[0],14)
assert.equal(variant.project.parts[0].model.loads[0].vector[0],100)
assert.equal(variant.project.cases[2].loads[0].vector[0],150)
assert.equal(JSON.stringify(original),baseline)
const plate=plan(P.empty(),null,[{op:'example.add',example:'bore'}])
assert.equal(plate.project.parts.length,1)
const copy=plan(plate.project,plate.studyId,[{op:'geometry.edit',radius:12,copy:true}])
assert.equal(copy.project.parts[0].geometry.radius,10)
assert.equal(copy.project.parts[1].geometry.radius,12)
near(inspect(copy.project,copy.studyId).applied.forceN[0],1000)
let state={document:'test',revision:1,project:original,studyId:2}
let writes=0,cards=0
const r=create({read:()=>state,onReview(summary,candidate){
 assert.equal(candidate.project.studies.some(s=>s.id===candidate.studyId),true)
 assert(!('project' in summary))
 cards++
},onChange(){},commit(doc,rev,p,id){
 assert.equal(doc,state.document)
 assert.equal(rev,state.revision)
 writes++
 state={...state,project:p,studyId:id,revision:rev+1}
}})
const req={document:'test',baseRevision:1,studyId:2,requestId:'one',operations}
const a=r.stage(req,'mcp')
assert(!('project' in a)&&!('candidate' in a))
assert.equal(r.stage(req,'mcp').proposalId,a.proposalId)
assert.equal(cards,1)
assert.equal(writes,0)
assert.throws(()=>r.status(a.proposalId,'omp'))
assert.throws(()=>r.stage({...req,operations:[]},'mcp'))
state.busy=true
assert.throws(()=>r.apply(a.proposalId))
state.busy=false
state.revision++
assert.throws(()=>r.apply(a.proposalId))
assert.equal(writes,0)
const b=r.stage({...req,requestId:'two',baseRevision:2},'omp')
const c=r.stage({...req,requestId:'three',baseRevision:2},'local')
r.apply(b.proposalId)
assert.equal(writes,1)
assert.equal(r.status(b.proposalId,'omp').status,'applied')
assert.throws(()=>r.apply(b.proposalId))
assert.throws(()=>r.apply(c.proposalId))
assert.equal(writes,1)
const old={summary:{converged:false,'Peak · mm':3},reason:'Target missed'}
assert.equal(query(old).review,true)
assert.equal(compare(old,{summary:{'Peak · mm':4}}).secondMinusFirst['Peak · mm'],1)
console.log('Assistant proposal, scope and result checks passed')

// Scale the unloaded rotor first. The reviewed operations supply all assignments.
const rotorOp={op:'part.create',geometry:{kind:'rotor',diameter:190,depth:24}}
const blankRotor=plan(P.empty(),null,[rotorOp]).project.parts[0].model
assert.deepEqual(blankRotor.supports,[])
assert.deepEqual(blankRotor.loads,[])
near(Math.max(...blankRotor.nodes.map(p=>p[0])),95)
near(Math.min(...blankRotor.nodes.map(p=>p[1])),-24)
const drive=plan(P.empty(),null,[rotorOp,{op:'support.add',group:'Hub bore',values:[0,0,0]},
 {op:'force.add',group:'Drive hole',vector:[0,-600,800]}])
const driveForce=inspect(drive.project,drive.studyId).applied.forceN
driveForce.forEach((v,i)=>near(v,[0,-600,800][i]))
assert.equal(require('../../examples/rotor.gfem.json').nodes[0][0],76)
assert.throws(()=>plan(P.empty(),null,[{...rotorOp,geometry:{...rotorOp.geometry,depth:0}}]),/depth/)
