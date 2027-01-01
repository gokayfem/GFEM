'use strict'
// node --expose-gc bench-memory.cjs [force changes per block, default 40]
// Keep one Wasm runtime and both input models alive. Discard each solve output.
const assert=require('node:assert/strict')
const {setImmediate:tick}=require('node:timers/promises')
const E=require('../../src/mechanics/elements'),P=require('../../src/project/project'),rt=require('../../src/models/model').getGFEM()
const rotor=require('../../examples/rotor.gfem.json')
const project=P.empty(),id=P.addModel(project,structuredClone(rotor),'structural',{})
const changes=Number(process.argv[2]??40)
assert(global.gc,'Run with node --expose-gc')
assert(Number.isSafeInteger(changes)&&changes>0,'Expected positive integer block size')

async function sample(){
 // Allow backing-store finalizers and external-memory accounting to catch up.
 for(let i=0;i<3;i++){await tick();global.gc()}
 const {heapUsed,arrayBuffers,external,rss}=process.memoryUsage()
 return {heapUsed,arrayBuffers,external,rss}
}
async function measure(isProject){
 const model=isProject?project.parts[0].model:rotor
 let cache
 function run(i){
  model.loads[0].vector[2]=800+10*i
  if(isProject)cache.execute(project,id)
  else cache.solve(model)
  assert(cache.stats.retained)
  assert.equal(cache.stats.reused,i!==0)
 }
 const make=()=>isProject?P.runner(rt):E.session(rt)
 cache=make()
 for(let i=0;i<=10;i++)run(i)
 cache.clear()
 assert.equal(cache.stats,null)
 const baseline=await sample()
 run(0)
 const first=await sample()
 for(let i=1;i<=changes;i++)run(i)
 const block1=await sample()
 for(let i=changes+1;i<=2*changes;i++)run(i)
 const block2=await sample()
 cache.clear()
 assert.equal(cache.stats,null)
 const cleared=await sample()
 cache=make()
 run(0)
 cache=null
 const droppedWithoutClear=await sample()
 return {baseline,first,block1,block2,cleared,droppedWithoutClear}
}
async function main(){
 const report={node:process.version,platform:process.platform,arch:process.arch,
  units:'bytes',changesPerBlock:changes,warmupChanges:10,cold:await sample(),
  session:await measure(false),runner:await measure(true)}
 console.log(JSON.stringify(report,null,2))
}
main().catch(e=>{console.error(e);process.exitCode=1})
