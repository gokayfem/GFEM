'use strict'
const assert=require('node:assert/strict')
const impact=require('../../src/studies/impact-study')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const clone=x=>JSON.parse(JSON.stringify(x))
const {model,options}=impact.multi()
require('../../src/project/contract')(model,require('../../src/mesh/shapes'))
require('../../src/mechanics/elements').inspect(model,rt)
const saved=clone({model,options})
const run=(changes={},backend)=>impact.run(model,{...options,...changes},backend)
const full=run(),s=full.summary
assert.deepEqual({model,options},saved)
const normal=i=>'Pair '+i+' normal · N'
const integral=rows=>rows.slice(1).reduce((sum,[t,f],i)=>sum+.5*(t-rows[i][0])*(f+rows[i][1]),0)
const a=full.curves[normal(1)],b=full.curves[normal(2)]
assert.ok(a.some(([,f],i)=>f>0&&b[i][1]>0))
assert.equal(a.at(-1)[1]+b.at(-1)[1],0)
for(let i=0;i<a.length;i++){
 assert.equal(full.curves['Normal contact · N'][i][1],a[i][1]+b[i][1])
 assert.equal(full.curves['Penetration · mm'][i][1],Math.max(
  full.curves['Pair 1 penetration · mm'][i][1],full.curves['Pair 2 penetration · mm'][i][1]))
}
assert.ok(Math.abs(integral(a)+integral(b)-s.impulse)<1e-16)
// Both strikers are sliding throughout contact, with different Coulomb caps.
assert.ok(Math.abs(.25*integral(a)+.1*integral(b)-s.frictionImpulse)<1e-16)
assert.ok(s.frictionLoss>0&&s.momentumError<1e-14&&s.angularError<1e-13)
assert.ok(s.minJ>.95&&s.minJ<1&&s.maxEnergyError<2e-4)
const fine=run({maxDt:5e-7}).summary
assert.ok(fine.maxEnergyError<s.maxEnergyError)
assert.ok(Math.abs(fine.impulse/s.impulse-1)<.001)
assert.ok(Math.abs(fine.frictionLoss/s.frictionLoss-1)<.001)
const [left,right]=options.pairs
for(const pair of options.pairs){
 const one=run({pairs:[pair]})
 const untouched=pair===left?44:36
 for(let i=untouched;i<untouched+8;i++){
  assert.ok(Math.hypot(...one.V[i].map((v,j)=>v-options.velocity[i][j]))<1e-7)
  assert.ok(full.V[i][2]>0)
 }
}
for(const backend of [undefined,rt]){
 const part=run({pauseAfter:80},backend)
 assert.ok(part.curves[normal(1)].at(-1)[1]>0&&part.curves[normal(2)].at(-1)[1]>0)
 const restart=clone(part.checkpoint),resumed=run({restart},backend)
 assert.deepEqual(resumed,backend?run({},backend):full)
 assert.ok(resumed.U.every((u,i)=>Math.hypot(...u.map((x,j)=>x-full.U[i][j]))<1e-8))
 assert.throws(()=>run({restart,pairs:[right,left]},backend),/revision/)
}
assert.throws(()=>run({pairs:[]}),/pairs/)
assert.throws(()=>run({pairs:[left,left]}),/Duplicate/)
// Reversed group order and winding must not hide a reciprocal interface.
const aliases={...model,groups:{...model.groups,
 Lower:[model.groups.Striker[1].slice().reverse()],Upper:[model.groups.Target[0].slice().reverse()]}}
const reverse={...left,master:'Lower',slave:'Upper'}
for(const pairs of [[left,reverse],[reverse,left]])
 assert.throws(()=>impact.run(aliases,{...options,pairs,pauseAfter:1}),/Reciprocal/)
// Disjoint node sets on one connected solid still constitute self-contact.
assert.throws(()=>run({pairs:[right,{...left,master:'Crown',friction:0}]}),/Self-contact/)
assert.throws(()=>run({pairs:undefined,master:'Crown',slave:'Striker',penalty:25}),/Self-contact/)
assert.throws(()=>run({pairs:[left,{...right,friction:-1}]}),/friction/)
assert.throws(()=>run({pairs:[left,{...right,penalty:0}]}),/penalty/)
assert.throws(()=>run({friction:.3}),/top-level/)
assert.throws(()=>run({pairs:[left,{...right,extra:1}]}),/Unsupported/)

// A single corner node simultaneously hits two orthogonal deformable faces.
// First drift closes both gaps by 0.0001 mm. Each wall reacts independently.
const corner={
 props:model.props,
 nodes:[[0,-2,-2],[0,4,-2],[0,-2,4],[-1,-2,-2],
        [-2,0,-2],[-2,0,4],[4,0,-2],[-2,-1,-2],
        [.0001,.0001,0],[1,.2,0],[.2,1,0],[.2,.2,1]],
 elements:[[0,2,1,3],[4,6,5,7],[8,9,10,11]].map(nodes=>({type:'Tet4',nodes})),
 groups:{X:[[0,1,2]],Y:[[4,5,6]],Tip:[[8,9,10]]}
}
const cornerOptions={duration:2e-7,maxDt:1e-7,velocity:corner.nodes.map((_,i)=>i<8?[0,0,0]:[-2000,-2000,0]),
 pairs:[{master:'X',slave:'Tip',penalty:10},{master:'Y',slave:'Tip',penalty:20}]}
const hit=impact.run(corner,cornerOptions)
assert.ok(Math.abs(hit.curves[normal(1)][1][1]-.001)<1e-14)
assert.ok(Math.abs(hit.curves[normal(2)][1][1]-.002)<1e-14)
assert.equal(hit.summary.facetChanges,0)
assert.ok(hit.summary.momentumError<1e-14&&hit.summary.angularError<1e-13)
console.log('Multi-body impact passed simultaneous contact, independent friction, conservation, restart and Blood parity checks.')

