'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const manifest=require('../../native/wasm-manifest.js')

manifest.verify()
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gfem-manifest-'))
const put=(name,text)=>fs.writeFileSync(path.join(dir,name),text)
try{
 put('b.blood','two\nlines\n')
 put('a.blood','one\n')
 put('gfem.wasm',Buffer.from([0,97,115,109,1,0,0,0]))
 assert.throws(()=>manifest.verify(dir),/Missing/)
 const saved=manifest.write(dir)
 assert.equal(saved.sourceFiles,2)
 assert.deepEqual(manifest.verify(dir),saved)

 // Line endings, creation order, caches and unrelated files do not matter.
 fs.unlinkSync(path.join(dir,'a.blood'))
 put('a.blood','one\r\n')
 put('b.blood','two\r\nlines\n')
 put('notes.txt','ignored')
 fs.mkdirSync(path.join(dir,'.gfem-cache'))
 put('.gfem-cache/c.blood','cached\n')
 assert.deepEqual(manifest.verify(dir),saved)

 put('a.blood','edited\n')
 assert.throws(()=>manifest.verify(dir),/sources changed/)
 put('a.blood','one\n')
 fs.renameSync(path.join(dir,'a.blood'),path.join(dir,'c.blood'))
 assert.throws(()=>manifest.verify(dir),/sources changed/)
 fs.renameSync(path.join(dir,'c.blood'),path.join(dir,'a.blood'))
 fs.mkdirSync(path.join(dir,'sub'))
 put('sub/d.blood','more\n')
 assert.throws(()=>manifest.verify(dir),/sources changed/)
 fs.unlinkSync(path.join(dir,'sub/d.blood'))
 manifest.verify(dir)

 put('gfem.wasm',Buffer.from([0,97,115,109,1,0,0,1]))
 assert.throws(()=>manifest.verify(dir),/gfem\.wasm does not match/)

 // The command line writes and verifies beside itself.
 fs.copyFileSync(require.resolve('../../native/wasm-manifest.js'),path.join(dir,'wasm-manifest.js'))
 const run=flag=>spawnSync(process.execPath,[path.join(dir,'wasm-manifest.js'),flag],{encoding:'utf8'})
 assert.equal(run('--verify').status,1)
 assert.equal(run('--write').status,0)
 assert.equal(run('--verify').status,0)
 assert.equal(run('--other').status,1)
}finally{fs.rmSync(dir,{recursive:true,force:true})}
console.log('WebAssembly manifest passed.')
