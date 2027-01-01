'use strict'
const assert=require('node:assert/strict')
const combine=require('../../src/geometry/boolean')
const prepare=require('../../src/geometry/float-solid')
const check=require('../../src/print/intersections')
const audit=require('../../src/print/audit')
const stl=require('../../src/print/stl')
const engine=require('../../src/geometry/engine')
const volume=require('../../src/geometry/volume')
async function run(){
 const {validCall}=await import('../../tools/agent/tools.mjs')
 const accepts=recipe=>validCall('stage_geometry',{recipe})
 const op={kind:'combine',operation:'difference',base:0,tool:1}
 assert(accepts(op))
 for(const patch of [{tool:0},{fill:1},{base:32},{operation:'add'},{stl:'true'}])assert(!accepts({...op,...patch}))
 const mod=await (await import('../../native/manifold/manifold.mjs')).default()
 mod.setup()
 function cube(x){
  return engine.build({kind:'extrude',profile:[[x,0],[x+2,0],[x+2,2],[x,2]],height:2})
 }
 for(const [op,v] of [['union',12],['difference',4],['intersection',4]]){
  const solid=engine.build(combine(mod,[cube(0),cube(1)],op))
  assert(solid.report.ok)
  assert(Math.abs(solid.report.volume-v)<1e-8)
 }
 assert.throws(()=>combine(mod,[cube(0),cube(3)],'intersection'),/empty/)
 const bird=engine.build(require('../../web/ui/studio-demo')())
 const result=combine(mod,[bird],'union',true)
 const {vertices,deviation}=prepare(result.vertices,result.triangles,check)
 assert(deviation<=.00003)
 const decoded=stl.read(stl.write({vertices,faces:result.triangles}))
 const report=audit.check(decoded)
 assert(report.ok)
 assert.equal(report.components,1)
 assert.equal(report.openEdges,0)
 assert.equal(check.check(decoded).pairs,0)
 assert(volume.build({vertices:decoded.vertices,triangles:decoded.faces},20).elements.length>0)
 console.log('Boolean volumes, binary STL round trip and Hex8 conversion passed')
}
run().catch(e=>{console.error(e);process.exitCode=1})
