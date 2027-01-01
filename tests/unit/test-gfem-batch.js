'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const P=require('../../src/project/project'),batch=require('../../tools/cli/gfem-batch.cjs')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gfem-batch-'))
const input=path.join(dir,'input.json'),output=path.join(dir,'output.json')
const native=process.argv.includes('--native')
function cli(...ids){
 return spawnSync(process.execPath,[require.resolve('../../tools/cli/gfem-batch.cjs'),input,output,...ids.map(String),...(native?['--native']:[])],{encoding:'utf8'})
}
try{
 const p=P.empty(),first=P.addModel(p,P.example('structural').model)
 const second=P.addStudy(p,p.parts[0].id,'structural','Double load')
 P.capture(p,second,'Load B')
 p.cases[0].loads[0].vector[0]*=2
 const c=P.example('convergence')
 const check=P.addModel(p,c.model,'convergence',{...c.options,maxLevels:3,tolerance:1e-14})
 const raw='\uFEFF'+JSON.stringify(p)
 fs.writeFileSync(input,raw)
 for(const bad of ['0','1.5','1e2','-1','9007199254740992'])assert.throws(()=>batch([input,output,bad]),/Invalid study/)
 assert.throws(()=>batch([input,output]),/Usage/)
 assert.throws(()=>batch([input,output,...Array(65).fill('2')]),/64 runs/)
 assert.throws(()=>batch([input,output,String(first),'999']),/Unknown study/)
 assert.throws(()=>batch([input,input,String(first)]),/EEXIST/)
 assert(!fs.existsSync(output))
 const ids=[second,first,first,check,first]
 const run=cli(...ids)
 assert.equal(run.status,2,run.stderr)
 const summary=JSON.parse(run.stdout)
 assert.equal(summary.bytes,fs.statSync(output).size)
 assert.equal(summary.reused,2)
 assert(summary.missed&&summary.elapsedMs>0)
 const data=fs.readFileSync(output,'utf8'),out=JSON.parse(data)
 assert.equal(out.backend,native?'native':'wasm')
 assert.deepEqual(out.project,JSON.parse(JSON.stringify(p)))
 assert.deepEqual(out.runs.map(r=>r.study),ids)
 assert.deepEqual(out.runs.map(r=>r.stats?.reused),[false,true,true,undefined,false])
 const rt=native?require('../../src/solver/native-elements')():undefined
 try{
  for(const r of out.runs){
   assert(Number.isFinite(r.elapsedMs)&&r.elapsedMs>=0)
   assert.deepEqual(r.result,JSON.parse(JSON.stringify(P.execute(p,r.study,rt))))
  }
 }finally{rt?.close()}
 assert.equal(cli(first).status,1)
 assert.equal(fs.readFileSync(output,'utf8'),data)
 assert.equal(fs.readFileSync(input,'utf8'),raw)
 fs.unlinkSync(output)
 assert.equal(cli(second,first).status,0)
 fs.unlinkSync(output)
 p.studies.at(-1).options.tolerance=-1
 fs.writeFileSync(input,JSON.stringify(p))
 const failure=cli(first,check)
 assert.equal(failure.status,1)
 assert.match(failure.stderr,/Run 2 .*tolerance/)
 assert(!fs.existsSync(output))
 fs.truncateSync(input,32*1024*1024+1)
 assert.throws(()=>batch([input,output,String(first)]),/32 MiB/)
 console.log('Batch order, reuse, independent solves, exit codes and file protections passed ('+out.backend+').')
}finally{
 for(const file of [input,output])if(fs.existsSync(file))fs.unlinkSync(file)
 fs.rmdirSync(dir)
}
