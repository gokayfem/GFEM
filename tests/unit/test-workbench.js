'use strict'
const assert=require('node:assert/strict')
const lib=require('../../src/mechanics/elements')
const {key,plane,grow,measure,create}=require('../../src/mesh/facet-selection')
const example=require('../../src/models/element-examples')
const modalBeam=require('../../src/models/modal-example')
const near=(a,b,tol=1e-8)=>assert(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b)
function vector(actual,expected){
 assert.equal(actual.length,expected.length)
 expected.forEach((v,i)=>near(actual[i],v))
}
function unchanged(model,fn){
 const before=structuredClone(model)
 try{return fn(model)}finally{assert.deepEqual(model,before)}
}
const inspect=m=>unchanged(m,lib.inspect)
const add=(m,...args)=>unchanged(m,x=>create(x,...args))
const has=(r,severity,re)=>r.issues.some(i=>i.severity===severity&&re.test(i.message))
const clean=r=>assert(!r.issues.some(i=>i.severity==='error'),JSON.stringify(r.issues))
const brick=example('Hex8')
const report=inspect(brick)
assert.equal(report.study,'Linear static')
assert.deepEqual(report.bodies,[{firstElement:1,elements:4,nodes:20,rigidDeficit:0}])
assert.equal(report.dofs,60)
assert.equal(report.free,48)
assert.equal(report.factor.free,48)
assert.equal(report.quality.sampled,32)
near(report.quality.minScaled,1)
near(report.quality.maxColumnRatio,40/24)
assert.deepEqual(report.issues,[])
vector(report.forceN,[0,0,0])
vector(report.momentNmm,[0,-44800,0])
assert.deepEqual(report.patches,[{group:'Tip',area:null}]) // linearly varying traction

// Six fixed translations on two points still allow rotation about their line.
for(const [nodes,deficit] of [[[],6],[[0],3],[[0,1],1],[[0,1,2],0]]){
 const r=inspect({...brick,supports:nodes.length?[{nodes,values:[0,0,0]}]:[]})
 assert.equal(r.bodies[0].rigidDeficit,deficit)
 assert.equal(has(r,'warning',/rigid motion/i),deficit>0)
 if(!nodes.length)assert(has(r,'error',/singular|factor/i))
 if(!deficit){clean(r);assert(r.factor)}
}
const two=structuredClone(brick),offset=two.nodes.length
two.nodes.push(...brick.nodes.map(([x,y,z])=>[x,y+100,z]))
two.elements.push(...brick.elements.map(e=>({...e,nodes:e.nodes.map(i=>i+offset)})))
const disconnected=inspect(two)
assert.deepEqual(disconnected.bodies.map(b=>b.rigidDeficit),[0,6])
assert(has(disconnected,'warning',/components/))
const local=inspect({...brick,supports:[{...brick.supports[0],basis:[[0,1,0],[-1,0,0],[0,0,1]]}]})
assert.equal(local.bodies[0].rigidDeficit,null)
clean(local)
const stretchy=inspect({...brick,nodes:brick.nodes.map(([x,y,z])=>[100*x,y,z])})
assert(has(stretchy,'warning',/stretch|column/i))

// Cross-sectional area = 960 mm². Uniform body force acts at X=60 mm.
const volume=120*40*24,rho=2.7e-9,weight=volume*rho*10000
const body={...brick,props:{...brick.props,rho},gravity:[0,0,-10000],loads:[]}
const top=lib.topology(body),tip=plane(top,0,120,0)
assert.deepEqual(tip,brick.groups.Tip.map(key))
assert.deepEqual(measure(top,[...tip,...tip]).facets,brick.groups.Tip)
const end=add(body,tip,'End load',{kind:'force',vector:[0,30,-20]})
const r=inspect(end)
clean(r)
vector(r.forceN,[0,30,-20-weight])
vector(r.momentNmm,[0,120*20+60*weight,120*30])
assert.equal(r.patches.length,1)
near(r.patches[0].area,960)
const overlap=add(end,tip,'End pressure',{kind:'pressure',value:2})
const sum=inspect(overlap)
assert(has(sum,'warning',/multiple distributed loads/))
vector(sum.forceN,[-1920,30,-20-weight])
vector(sum.momentNmm,r.momentNmm)
assert.deepEqual(sum.patches.map(p=>p.group),['End load','End pressure'])
const moment=inspect({...brick,loads:[{kind:'remote',group:'Tip',vector:[0,10,0],point:[130,0,4],moment:[1,2,3]}]})
vector(moment.forceN,[0,10,0])
vector(moment.momentNmm,[-39,2,1303])
const member=inspect(example('Shell4'))
assert.equal(member.bodies[0].rigidDeficit,null)
assert.equal(member.quality,null)
vector(member.forceN,[0,0,0])
near(member.momentNmm[1],-70000*40*4**3/12*(.2/120**2))

// Complete traces, including midside and face-center nodes, must be in the plane.
for(const type of ['Hex20','Hex27','Tet10']){
 const m=example(type),t=lib.topology(m)
 for(const [axis,pos,area] of [[0,120,960],[1,20,2880],[2,12,4800]]){
  const ids=plane(t,axis,pos,0)
  assert(ids.length)
  assert.deepEqual(new Set(grow(t,ids[0],0)),new Set(ids))
  near(measure(t,ids).area,area)
 }
 const ids=plane(t,0,120,0),face=t.bounds.get(ids[0]),index=face.inds.at(-1)
 const moved=structuredClone(m)
 moved.nodes[index][0]+=.125
 const curved=lib.topology(moved)
 assert(!plane(curved,0,120,.124).includes(ids[0]))
 assert(plane(curved,0,120,.125).includes(ids[0]))
 assert(measure(curved,ids).area>960)
}
const partition=example('Hex20')
partition.materials={A:{E:20000},B:{E:30000}}
partition.elements.forEach((e,i)=>e.material=i<2?'A':'B')
const split=lib.topology(partition),side=plane(split,2,12,0)
assert.equal(side.length,4)
assert.equal(grow(split,side[0],0).length,2)
const sheet=example('Quad8')
const t2=lib.topology(sheet),edge=plane(t2,1,12,0)
assert.equal(grow(t2,edge[0],0).length,4)
assert.equal(measure(t2,edge).nodes,9)
near(measure(t2,edge).area,120*40)
assert.equal(inspect({...sheet,supports:[{nodes:[0],values:[0,0]}]}).bodies[0].rigidDeficit,1)
const tube=example('Quad8','axisym'),ta=lib.topology(tube)
const annulus=Math.PI*(36**2-12**2)
near(measure(ta,plane(ta,1,120,0)).area,annulus)
near(measure(ta,plane(ta,0,36,0)).area,2*Math.PI*36*120)
const axial=inspect(tube)
assert.equal(axial.bodies[0].rigidDeficit,null)
assert.equal(axial.forceN,null)
assert.equal(axial.momentNmm,null)
near(axial.axialN,70*annulus)
const solid=example('Quad8','axisym')
solid.nodes.forEach(v=>v[0]-=12)
const ta0=lib.topology(solid),axis=plane(ta0,0,0,0)
assert.equal(axis.length,4)
assert.equal(measure(ta0,axis).area,0)
assert.throws(()=>add(solid,axis,'Zero area',{kind:'pressure',value:2}),/positive area/)
assert.throws(()=>inspect(solid),/symmetry axis/)
clean(inspect(add(solid,axis,'Axis restraint',{values:[0,null]})))

// A flood on the quadratic lug should follow the bore through both half groups.
const lug=structuredClone(require('../../examples/lug.json')),tl=lib.topology(lug)
const bore=[...lug.groups['Upper bore'],...lug.groups['Lower bore']].map(key)
const grown=grow(tl,bore[0],45)
assert.deepEqual(new Set(grown),new Set(bore))
assert(grow(tl,bore[0],5).length<grown.length)
near(measure(tl,grown).area,2*Math.PI*12*18,.001)
const base=plane(tl,2,0,1e-8)
assert.deepEqual(new Set(base),new Set(lug.groups['Base underside'].map(key)))
near(measure(tl,base).area,104*50)
const rebuilt=add({...lug,supports:[],loads:[]},base,'Mount',{values:[0,0,0]})
const bearing=add(rebuilt,grown,'Inner cylinder',{kind:'force',vector:[0,0,1200]})
const result=inspect(bearing)
clean(result)
assert.equal(result.bodies[0].rigidDeficit,0)
near(result.patches[0].area,measure(tl,grown).area)
vector(result.forceN,[0,0,1200])
assert(has(result,'warning',/scaled Jacobian/))
const radial=inspect(add(rebuilt,grown,'Internal pressure',{kind:'pressure',value:1}))
clean(radial)
vector(radial.forceN,[0,0,0])

const modal=modalBeam(),mt=lib.topology(modal),mtip=plane(mt,0,120,0)
const modalReport=inspect(add(modal,mtip,'Tip check'))
assert.equal(modalReport.study,'Modal')
assert.equal(modalReport.factor,null)
const tooFew=structuredClone(modal)
tooFew.supports=[{nodes:tooFew.nodes.map((_,i)=>i).slice(0,-1),values:[0,0,0]}]
tooFew.modal.count=4
assert(has(inspect(tooFew),'error',/modal.count/))
// Opposite faces share all eight nodes with the four unloaded faces.
const marks=require('../../src/mesh/facet-selection').assignments({groups:{Pair:[[0,1,2,3],[4,5,6,7]]},loads:[{kind:'pressure',group:'Pair'}]})
assert.equal(marks.size,2)
assert(!marks.has('0,1,4,5'))
assert(has(inspect(modalBeam(22)),'error',/256/))
assert.throws(()=>add(modal,mtip,'Push',{kind:'force',vector:[1,0,0]}),/nonmodal/)
for(const study of ['steps','transient']){
 const settings={factors:[0,.5],loadFactors:[[0,.2]]}
 if(study==='transient')settings.dt=.001
 const m={...body,loads:[{kind:'force',group:'Tip',vector:[0,1,0]}],[study]:settings}
 const next=add(m,tip,'Additional',{kind:'traction',vector:[.5,0,0]})
 assert.deepEqual(next[study].loadFactors,[[0,.2],null])
 const check=inspect(next)
 assert.equal(check.factor,null)
 assert.equal(check.study,study==='steps'?'Stepped':'Transient')
 vector(check.forceN,[480,1,-weight])
}
// Inspection and the solver must reject the same incomplete histories.
// Drafts remain usable by topology while a user edits the two factor rows.
const transient={dt:.001,factors:[0,1]}
for(const [patch,reason] of [
 [{transient:{}},/dt must be positive/],
 ...[0,-1,Infinity,1e-300,1e300,'1'].map(dt=>[{transient:{...transient,dt}},/dt must be positive/]),
 [{transient:{dt:.1}},/2 to 10001/],
 [{transient:{...transient,factors:[0]}},/2 to 10001/],
 [{transient:{...transient,factors:[0,NaN]}},/non-finite history/],
 [{transient:{...transient,supportFactors:[1]}},/supportFactors/],
 [{transient:{...transient,supportFactors:Array(2)}},/non-finite history/],
 [{transient:{...transient,beta:-.1}},/damping/],
 [{steps:{}},/finite factors/],
 [{steps:{factors:[]}},/finite factors/],
 [{steps:{factors:[Infinity]}},/finite factors/],
 [{steps:{factors:Array(10002).fill(1)}},/finite factors/],
 [{steps:{factors:[1],supportFactors:[0,1]}},/supportFactors/],
 [{steps:{factors:[1],supportFactors:[NaN]}},/supportFactors/],
 [{steps:{factors:[1],loadFactors:[[0,1]]}},/loadFactors/]
]){
 const m={...body,...patch}
 lib.topology(m)
 assert.throws(()=>inspect(m),reason)
 assert.throws(()=>lib.solve(m),reason)
}
for(const name of ['',' A','Tip','__proto__','constructor','a\\b','a"b','\n','a'.repeat(81)])
 assert.throws(()=>add(body,tip,name),/unique region/)
assert.throws(()=>add(body,[],'Empty'),/at least one/)
assert.throws(()=>add(body,tip,'None',{values:[null,null,null]}),/Restrain/)
assert.throws(()=>add(body,tip,'Bad',{kind:'pressure',value:Infinity}),/pressure/)
assert.throws(()=>measure(top,['missing']),/no longer/)
assert.throws(()=>grow(top,'missing',0),/seed/)
for(const angle of [-1,91,NaN])assert.throws(()=>grow(top,tip[0],angle),/angle/)
for(const args of [[3,1,0],[0,NaN,1],[1,0,-1]])assert.throws(()=>plane(top,...args),/plane/)
assert.throws(()=>inspect({...brick,groups:{...brick.groups,Tip:[...brick.groups.Tip,...brick.groups.Tip]}}),/distinct/)
assert.throws(()=>inspect({...brick,loads:[{kind:'pressure',group:'Missing',value:1}]}),/nonempty group/)
assert.throws(()=>inspect({...brick,props:{E:-5}}),/positive/)
assert.throws(()=>inspect({...brick,nodes:brick.nodes.map(([x,y,z])=>[-x,y,z])}),/Element 1/)
console.log('Workbench inspection and selection passed: rigid rank, quality, load resultants, gravity, regions, curved traces, study guards and input integrity.')
