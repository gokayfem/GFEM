'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const P=require('../../src/project/project')
const stream=require('../../tools/cli/gfem-stream')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gfem-stream-'))
const input=path.join(dir,'case.json'),output=path.join(dir,'fields.ndjson')
const p=P.empty('Motion Δ')
const {model,options}=P.example('moving')
const id=P.addModel(p,model,'moving',options)
const single=P.addModel(p,P.example('structural').model)
const args=[input,String(id),output]
try{
 fs.writeFileSync(input,JSON.stringify(p))
 const run=require('node:child_process').spawnSync(process.execPath,[require.resolve('../../tools/cli/gfem-stream'),...args],{encoding:'utf8'})
 assert.equal(run.status,0,run.stderr)
 assert.match(run.stdout,/361 frames/)
 const raw=fs.readFileSync(output,'utf8')
 assert(raw.endsWith('\n'))
 const rows=raw.trimEnd().split('\n').map(line=>JSON.parse(line))
 const header=rows.shift(),end=rows.pop()
 assert.equal(header.type,'header')
 assert.deepEqual(header.project,JSON.parse(JSON.stringify(p)))
 assert.equal(header.units,P.units)
 assert.equal(header.study,id)
 assert.equal(header.runtime,'gfem.wasm')
 assert.equal(end.type,'end')
 assert.equal(end.abscissa,'Time · s')
 assert.equal(end.frames,361)
 assert.equal(rows.length,361)
 let count=0
 const result=P.execute(p,id,undefined,frame=>{
  assert.deepEqual(rows[count],JSON.parse(JSON.stringify({type:'frame',index:count,...frame})))
  count++
 })
 assert.equal(count,361)
 assert(result.timeline.length<count)
 assert.deepEqual(end.summary,result.summary)
 assert.throws(()=>stream(args),/already exists/)
 assert.equal(fs.readFileSync(output,'utf8'),raw)
 fs.unlinkSync(output)
 assert.throws(()=>stream([input,String(single),output]),/no field frames/)
 assert.throws(()=>stream([input,'99',output]),/Missing project reference/)
 const original=fs.writeSync
 let calls=0
 try{
  fs.writeSync=(...params)=>{
   if(++calls===5)throw Error('disk full')
   return original(...params)
  }
  assert.throws(()=>stream(args),/disk full/)
 }finally{fs.writeSync=original}
 assert.deepEqual(fs.readdirSync(dir),['case.json'])
 const link=fs.linkSync
 try{
  fs.linkSync=(temp,target)=>{
   fs.writeFileSync(target,'other writer',{flag:'wx'})
   link(temp,target)
  }
  assert.throws(()=>stream(args),{code:'EEXIST'})
 }finally{fs.linkSync=link}
 assert.equal(fs.readFileSync(output,'utf8'),'other writer')
 assert.deepEqual(fs.readdirSync(dir).sort(),['case.json','fields.ndjson'])
 console.log('Field stream passed. All 361 moving frames match, failures cleaned up, competing output preserved.')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
