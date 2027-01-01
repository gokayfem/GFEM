'use strict'
const a=require('node:assert/strict'),P=require('../../src/project/project'),convert=require('../../src/project/project-units')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
function near(x,y,tol=1e-7){a(Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' vs '+y)}
const p=P.empty()
const hot=P.engine('calibration').linkedExample()
const src=P.addModel(p,hot.model,'calibration',hot.options)
const {part}=P.resolve(p,src)
const temp=P.addStudy(p,part.id,'thermal','Heating',hot.thermal)
const id=P.addStudy(p,part.id,'structural','Tension')
const load=P.capture(p,id,'Tension')
const study=P.lookup(p.studies,id)
study.temperature=temp
study.material=src
const str=JSON.stringify(p)
const r=P.execute(p,id)
a.equal(JSON.stringify(p),str)
a.deepEqual(P.parse(str),p)
near(r.summary['Min. modulus · MPa'],52500)
near(r.summary['Max. modulus · MPa'],67500)
near(r.balance.sum[0],0,1e-6)
a.throws(()=>P.remove(p,src),/dependent/)
const key=P.stamp(p,id),heatKey=P.stamp(p,temp),base=P.lookup(p.cases,load)
base.loads[0].vector[0]*=2
a.notEqual(P.stamp(p,id),key)
a.equal(P.stamp(p,temp),heatKey)
const key2=P.stamp(p,id)
hot.thermal.boundaries[1].temperature-=10
a.notEqual(P.stamp(p,id),key2)
const edited=structuredClone(part.model)
edited.nodes[0][0]-=1
a.throws(()=>P.replace(p,id,edited),/connectivity/)
for(const mutate of [x=>x.seq=-1,x=>x.units='SI',x=>x.version=2,x=>x.parts[0].id=x.studies[0].id,
 x=>x.studies[1].part=99,x=>x.studies[2].temperature=x.studies[2].id]){
 const doc=P.parse(str)
 mutate(doc)
 a.throws(()=>P.validate(doc))
}
const warning=P.empty(),example=P.example('thermal')
const heat=P.addModel(warning,example.model,'thermal',{...example.options,k:10,steps:1,dt:1,capacity:'consistent',boundaries:[{group:'Root',temperature:120}]})
const cl=P.addStudy(warning,warning.parts[0].id,'structural')
warning.studies.at(-1).temperature=heat
a(P.execute(warning,cl).summary['Boundary envelope excursion · K']>10)
const bracket=P.empty('Bonded bracket'),bid=require('../../src/studies/bracket-study')(bracket)
a.deepEqual(bracket,require('../../examples/bracket.gfem.json'))
const applied=P.execute(bracket,bid)
for(const [j,v] of [114,0,0,0,5100,-1710].entries()){
 near(applied.balance.applied[j],v)
 near(applied.balance.support[j],-v,1e-6)
}
const m=P.example('structural').model
m.gravity=[0,0,-9810];m.props.rho=2.7e-9
m.loads.push({kind:'remote',group:'Tip',point:[120,40,25],moment:[0,120,0],vector:[200,0,-3]})
const si=convert(m,'toSI')
near(si.props.rho,2700)
near(si.props.E,m.props.E*1e6)
near(si.loads.at(-1).moment[1],.12)
near(si.gravity[2],-9.81)
const q=P.parse(JSON.stringify({format:'gfem-si',version:1,model:si}))
const i=q.studies[0].id,dir=P.empty()
const j=P.addModel(dir,m)
const reference=P.execute(dir,j),u=P.execute(q,i)
near(u.summary['Peak translation · mm'],reference.summary['Peak translation · mm'])
u.balance.sum.forEach(x=>near(x,0,1e-6))
u.balance.applied.forEach((v,d)=>near(v,reference.balance.applied[d]))
q.studies[0].options.origin=[25,75,33]
const shifted=P.execute(q,i)
near(shifted.balance.applied[5],u.balance.applied[5]-25*u.balance.applied[1]+75*u.balance.applied[0])
a.throws(()=>convert(P.example('impact').model,'toSI'))
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gfem-test-'))
const source=path.join(tmp,'project.json'),out=path.join(tmp,'result.json')
const run=(...argv)=>spawnSync(process.execPath,[path.join(__dirname,'../../tools/cli/gfem-run.js'),source,...argv])
try{
 fs.writeFileSync(source,str)
 a.equal(JSON.parse(run().stdout).length,3)
 a.equal(run(String(id),out).status,0)
 near(JSON.parse(fs.readFileSync(out)).result.summary['Peak translation · mm'],r.summary['Peak translation · mm'])
 a.equal(run(String(id),out).status,1)
}finally{
 for(const f of [source,out])if(fs.existsSync(f))fs.unlinkSync(f)
 fs.rmdirSync(tmp)
}
console.log('Shared identities, links, calibration field, unit conversion, two reaction origins and project CLI passed.')
