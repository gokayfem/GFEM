'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const P=require('../../src/project/project')
const series=require('../../tools/cli/gfem-series')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gfem-series-'))
const input=path.join(dir,'case.json')
function values(xml,name){
 const text=xml.split('Name="'+name+'"')[1].split('>')[1].split('<')[0]
 return text.split(' ').map(Number)
}
function verify(kind,count){
 const p=P.empty(),{model,options}=P.example(kind)
 const id=P.addModel(p,model,kind,options)
 const out=path.join(dir,kind),args=[input,String(id),out]
 fs.writeFileSync(input,JSON.stringify(p))
 const run=require('node:child_process').spawnSync(process.execPath,[require.resolve('../../tools/cli/gfem-series'),...args],{encoding:'utf8'})
 assert.equal(run.status,0,run.stderr)
 const index=path.join(out,'study.pvd'),xml=fs.readFileSync(index,'utf8')
 const datasets=[...xml.matchAll(/<DataSet timestep="([^"]+)" group="" part="0" file="([^"]+)"\/>/g)]
 assert.equal(datasets.length,count)
 let i=0
 P.execute(p,id,undefined,f=>{
  const [,time,file]=datasets[i++]
  const v=fs.readFileSync(path.join(out,file),'utf8')
  assert.equal(+time,f.at)
  assert.deepEqual(values(v,'TimeValue'),[f.at])
  if(i===1){
   assert.deepEqual(values(v,'positions_mm'),model.nodes.flat())
   assert.deepEqual(values(v,'connectivity'),model.elements.flatMap(e=>e.nodes))
   assert.deepEqual(values(v,'types'),model.elements.map(e=>e.type==='Tet4'?10:12))
   assert.equal(values(v,'offsets').at(-1),values(v,'connectivity').length)
  }
  if(f.temperature)assert.deepEqual(values(v,'temperature_C'),f.temperature)
  if(f.U)assert.deepEqual(values(v,'displacement_mm'),f.U.flatMap(u=>u.slice(0,3)).map(x=>x||0))
  if(f.cellPressure){
   assert.deepEqual(values(v,'is_fluid'),f.cellPressure.map(x=>Number(x!==null)))
   assert.deepEqual(values(v,'pressure_MPa'),f.cellPressure.map(x=>x||0))
  }
 })
 assert.equal(i,count)
 assert.throws(()=>series(args),{code:'EEXIST'})
 assert.equal(fs.readFileSync(index,'utf8'),xml)
 return args
}
try{
 verify('moving',361)
 verify('thermal',61)
 const args=verify('visco',121)
 const failed=args[2]=path.join(dir,'failed')
 const write=fs.writeFileSync
 let n=0
 try{
  fs.writeFileSync=(...params)=>{
   if(++n===3)throw Error('disk full')
   return write(...params)
  }
  assert.throws(()=>series(args),/disk full/)
 }finally{fs.writeFileSync=write}
 assert(!fs.existsSync(failed))
 try{
  fs.writeFileSync=(...params)=>{
   write(path.join(failed,'frame-00001.vtu'),'keep')
   return write(...params)
  }
  assert.throws(()=>series(args),{code:'EEXIST'})
 }finally{fs.writeFileSync=write}
 assert.deepEqual(fs.readdirSync(failed),['frame-00001.vtu'])
 assert.equal(fs.readFileSync(path.join(failed,'frame-00001.vtu'),'utf8'),'keep')
 console.log('VTK series passed. Verified all moving, thermal and visco frames, collisions and cleanup.')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
