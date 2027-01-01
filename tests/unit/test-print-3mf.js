'use strict'
const assert=require('node:assert/strict')
const {write}=require('../../src/print/three-mf')
const zip=require('../../src/print/zip')
const mesh={name:'A & "<B>"',vertices:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],faces:[[0,2,1],[0,1,3],[1,2,3],[2,0,3]]}
async function test(){
 const bytes=write(mesh)
 assert.ok(bytes instanceof Uint8Array)
 const parts=await zip.unpack(bytes)
 const xml=path=>new TextDecoder().decode(parts[path])
 assert.match(xml('[Content_Types].xml'),/3dmanufacturing-3dmodel/)
 assert.match(xml('_rels/.rels'),/Target="\/3D\/3dmodel.model"/)
 const model=xml('3D/3dmodel.model')
 assert.match(model,/unit="millimeter"/)
 assert.match(model,/name="A &amp; &quot;&lt;B&gt;&quot;"/)
 assert.equal(model.match(/<vertex /g).length,4)
 assert.equal(model.match(/<triangle /g).length,4)
 assert.match(model,/<item objectid="1"/)
 assert.throws(()=>write({...mesh,faces:[[0,1,4]]}),/indices/)
 assert.throws(()=>write({...mesh,vertices:[[0,NaN,0]]}),/coordinates/)
}
test().catch(error=>{console.error(error);process.exitCode=1})
