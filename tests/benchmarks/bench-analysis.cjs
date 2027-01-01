'use strict'
// node tests/benchmarks/bench-analysis.cjs <baseline directory> [measured pairs] [warmup pairs]
// Set KOFFI_MODULE to an absolute Koffi module path to include Windows x64 DLLs.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {performance}=require('node:perf_hooks')
if(!process.argv[2])throw Error('Supply a baseline GFEM checkout to compare.')
const baseline=path.resolve(process.argv[2])
const repo=path.resolve(__dirname,'../..')
const sourcePath=require('./source-path')
const pairs=Number(process.argv[3]??9),warmups=Number(process.argv[4]??3)
assert([pairs,warmups].every(n=>Number.isSafeInteger(n)&&n>0),'Expected positive integer counts')
const rotor=require('../../examples/rotor.gfem.json')
const enhanced=require('../../src/project/project').engine('modes').enhanced()
const folders=[baseline,repo]
function median(values){
 const sorted=values.slice().sort((a,b)=>a-b),i=Math.floor(sorted.length/2)
 return (sorted[i]+sorted[sorted.length-1-i])/2
}
function job({P,rt},name){
 const modal=name==='enhancedModes',p=P.empty()
 const {model,options}=structuredClone(modal?enhanced:{model:rotor,options:{}})
 const id=P.addModel(p,model,modal?'modes':'structural',options)
 const runner=name==='rotorChangingForce'&&P.runner?.(rt)
 return {
  session:!!runner,
  run(i){
   if(name==='rotorChangingForce')p.parts[0].model.loads[0].vector[2]=800+10*i
   const start=performance.now()
   const result=runner?runner.execute(p,id):P.execute(p,id,rt)
   const ms=performance.now()-start
   if(runner)assert.equal(runner.stats.reused,i>0,'Unexpected factor reuse')
   return {result,ms}
  }
 }
}
function compare(engines,name){
 const jobs=engines.map(engine=>job(engine,name)),a=[],b=[],ratios=[]
 for(let i=0;i<warmups+pairs;i++){
  // Alternate which engine runs first. Keep both results alive through the pair.
  const first=i%2,run=[]
  run[first]=jobs[first].run(i)
  run[1-first]=jobs[1-first].run(i)
  assert.deepStrictEqual(run[1].result,run[0].result)
  if(i<warmups)continue
  a.push(run[0].ms)
  b.push(run[1].ms)
  ratios.push(run[0].ms/run[1].ms)
 }
 return {baselineSession:jobs[0].session,currentSession:jobs[1].session,
  baselineMedianMs:median(a),currentMedianMs:median(b),medianPairedSpeedup:median(ratios),baselineMs:a,currentMs:b}
}
function benchmark(target){
 const engines=[]
 try{
  for(const dir of folders){
   const P=require(sourcePath(dir,'src/project/project'))
   const rt=target==='dll'?require(sourcePath(dir,'src/solver/native-elements'))():
    require(sourcePath(dir,'src/solver/bridge'))(fs.readFileSync(sourcePath(dir,'native/gfem.wasm')))
   engines.push({P,rt})
  }
  return Object.fromEntries(['rotorFresh','rotorChangingForce','enhancedModes'].map(name=>[name,compare(engines,name)]))
 }finally{for(const {rt} of engines.reverse())rt.close?.()}
}
const report={
 environment:{node:process.version,v8:process.versions.v8,platform:process.platform,release:os.release(),
  arch:process.arch,cpu:os.cpus()[0]?.model},
 baseline:path.basename(baseline),current:path.basename(repo),pairs,warmups,
 verification:'Full project outputs deep-strict-equal for every pair within each backend',
 wasm:benchmark('wasm')
}
if((process.platform==='win32'?process.arch==='x64':['linux','darwin'].includes(process.platform))&&process.env.KOFFI_MODULE)report.dll=benchmark('dll')
else report.dll={skipped:'Requires a supported platform and KOFFI_MODULE'}
console.log(JSON.stringify(report,null,2))
