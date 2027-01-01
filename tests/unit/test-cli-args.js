'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const P=require('../../src/project/project')
const cli=require('../../tools/cli/cli-args')
const root=path.join(__dirname,'../..')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gfem-cli-'))
const file=name=>path.join(dir,name)
function run(tool,args,status,preload=[]){
 const r=spawnSync(process.execPath,[...preload,path.join(root,'tools/cli',tool),...args],{cwd:dir,encoding:'utf8',timeout:60000})
 assert.equal(r.status,status,tool+' '+args.join(' ')+': '+(r.stderr||r.error))
 return status?r.stderr:r.stdout
}
try{
 for(const tool of ['gfem-run.js','gfem-batch.cjs','gfem-series.js','gfem-stream.js','inventory.js','spatial-cli.cjs','study.js']){
  assert.match(run(tool,['--help'],0),/tools\/cli\//)
  run(tool,['--bogus'],1)
 }
 assert.deepEqual(fs.readdirSync(dir),[])

 assert.deepEqual(cli.parse(['a','--native','-1'],'u',{min:2,native:true}),{args:['a','-1'],native:true})
 assert.throws(()=>cli.parse(['--native','--native','a'],'u',{native:true}),/Unexpected option/)
 for(const bad of ['abc','','0','1e1','0x2',' 2'])assert.throws(()=>cli.studyId(bad),/Invalid study ID/)
 assert.equal(cli.decimal('.5e1'),5)
 assert(Number.isNaN(cli.decimal('0x10')))

 const p=P.empty(),{model,options}=P.example('thermal')
 const transient=String(P.addModel(p,model,'thermal',options))
 const {steps,dt,...steadyOptions}=options
 const steady=String(P.addModel(p,model,'thermal',steadyOptions))
 const input=file('case.json'),taken=file('taken.json')
 fs.writeFileSync(input,JSON.stringify(p))
 fs.writeFileSync(taken,'keep')

 assert.match(run('gfem-run.js',[input,'abc'],1),/Invalid study ID/)
 run('gfem-run.js',[input,''],1)
 // Output problems surface before the project is even read.
 assert.match(run('gfem-run.js',[file('absent.json'),'2',taken],1),/already exists/)
 assert.match(run('gfem-run.js',[input,steady,file('nodir/o.json')],1),/does not exist/)
 assert.equal(fs.readFileSync(taken,'utf8'),'keep')

 assert.match(run('gfem-series.js',[input,steady,file('series')],1),/Steady thermal/)
 assert(!fs.existsSync(file('series')))
 const execute=P.execute
 try{
  P.execute=()=>assert.fail('solved a steady study')
  assert.throws(()=>require('../../tools/cli/gfem-series')([input,steady,file('series')]),/Steady thermal/)
 }finally{P.execute=execute}

 const stub=file('stub.cjs')
 fs.writeFileSync(stub,`const P=require(${JSON.stringify(path.join(root,'src/project/project.js'))})
P.execute=()=>({summary:{converged:false}})`)
 for(const tool of ['gfem-series.js','gfem-stream.js','gfem-run.js'])
  run(tool,[input,transient,file('missed')],2,['--require',stub])
 assert.deepEqual(fs.readdirSync(dir).sort(),['case.json','missed','stub.cjs','taken.json'])
 assert.match(run('gfem-stream.js',[input,transient,file('nodir/f.ndjson')],1),/does not exist/)

 const empty=file('null.json')
 fs.writeFileSync(empty,'null')
 assert.match(run('spatial-cli.cjs',['surface',empty,'1','tri',file('o.obj')],1),/JSON object/)
 assert.match(run('spatial-cli.cjs',['fluid',empty,'1',file('o.csv')],1),/JSON object/)
 assert.match(run('spatial-cli.cjs',['surface','torus','0x10','tri',file('o.obj')],1),/decimal/)

 // The inventory is regenerated in place.
 fs.writeFileSync(file('inv.csv'),'old')
 run('inventory.js',[file('inv.csv')],0)
 assert.match(fs.readFileSync(file('inv.csv'),'utf8'),/collection/)
 run('inventory.js',['a.csv','b.csv'],1)
}finally{fs.rmSync(dir,{recursive:true,force:true})}
