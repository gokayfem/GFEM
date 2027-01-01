"use strict"
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {study}=require('../../tools/cli/study')
const X=Array.from({length:8},(_,i)=>[i&1,(i>>1)&1,i>>2])
const mesh={X,H:[[0,1,2,3,4,5,6,7]],regions:['Bar'],surfaces:{Root:[[0,4,6,2]],Tip:[[1,3,7,5]]}}
const config={materials:{Bar:[12,0,0,3]},supports:[{side:'Root',motion:[0,0,0]}],
 loads:[{side:'Tip',params:[2,14,0,0,0,0,0]}],
 dynamic:{steps:3,stride:1,dt:.5,curves:[[[0,0],[2,1],[3,0]]]}}
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gfem-study-check-')),out=path.join(dir,'result')
const write=fs.writeFileSync
try{
 assert.throws(()=>study(mesh,{...config,dynamic:{...config.dynamic,dampng:.1}},out),/config\.dynamic\.dampng/)
 assert.throws(()=>study(mesh,{...config,dynamic:[1]},out),/config\.dynamic/)
 assert.throws(()=>study(mesh,null,out),/config/)
 assert.throws(()=>study(mesh,config,path.join(dir,'missing','result')),/does not exist/)
 let n=0
 fs.writeFileSync=(...params)=>{
  if(++n===3)throw Error('disk full')
  return write(...params)
 }
 assert.throws(()=>study(mesh,config,out),/disk full/)
 assert(!fs.existsSync(out))
 // A file from another writer survives cleanup.
 fs.writeFileSync=(...params)=>{
  write(path.join(out,'step-1.vtu'),'keep')
  return write(...params)
 }
 assert.throws(()=>study(mesh,config,out),{code:'EEXIST'})
 assert.deepEqual(fs.readdirSync(out),['step-1.vtu'])
 fs.writeFileSync=write
 assert.equal(study(mesh,config,path.join(dir,'ok')).frames,4)
}finally{
 fs.writeFileSync=write
 fs.rmSync(dir,{recursive:true,force:true})
}
