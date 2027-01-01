'use strict'
// node tests/benchmarks/bench-dynamics.cjs <baseline-directory> [pairs]
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {performance}=require('node:perf_hooks')
if(!process.argv[2])throw Error('Supply a baseline GFEM checkout to compare.')
const baseline=path.resolve(process.argv[2])
const repo=path.resolve(__dirname,'../..')
const sourcePath=require('./source-path')
const pairs=Number(process.argv[3]??7)
assert(Number.isSafeInteger(pairs)&&pairs>0,'Expected a positive number of pairs')
const warmups=2,damSteps=10

function suite(dir){
 const load=name=>require(sourcePath(dir,name))
 const rt=load('src/solver/bridge')(fs.readFileSync(sourcePath(dir,'native/gfem.wasm')))
 function study(name,example='example',changes={}){
  const api=load(name)
  const {model,options}=api[example]()
  Object.assign(options,changes)
  return ()=>api.run(model,options,rt)
 }
 const sph=load('src/fluids/sph'),scene={...load('src/fluids/sph-scenes')('dam',16),scheme:'PBF'}
 return {
  'moving-fluid':study('src/studies/moving-fluid'),
  'impact-mixed':study('src/studies/impact-study','mixed'),
  'thermal-600':study('src/studies/thermal-study','example',{steps:600}),
  'PBF-dam-16':()=>{
   const sim=sph(scene,rt)
   try{
    for(let i=0;i<damSteps;i++)sim.step()
    return sim.snapshot()
   }finally{sim.close()}
  }
 }
}

// Compare complete fields, histories and summaries after stopping both timers.
function compare(a,b,stats,key){
 if(typeof a==='number'){
  assert(Number.isFinite(a)&&Number.isFinite(b),key+' nonfinite value')
  const error=Math.abs(a-b)/Math.max(1,Math.abs(a))
  assert(error<=1e-8,`${key}: ${a} vs ${b}`)
  stats.maxScaledError=Math.max(stats.maxScaledError,error)
 }else if(a!==null&&typeof a==='object'){
  assert.equal(b?.constructor,a.constructor,key)
  if(Array.isArray(a)||ArrayBuffer.isView(a)){
   assert.equal(a.length,b.length,key)
   for(let i=0;i<a.length;i++)compare(a[i],b[i],stats,key+'['+i+']')
  }else{
   assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),key)
   for(const k of Object.keys(a))compare(a[k],b[k],stats,key+'.'+k)
  }
 }else assert.equal(a,b,key)
}
function median(values){
 const sorted=values.slice().sort((a,b)=>a-b)
 return (sorted[Math.floor((values.length-1)/2)]+sorted[Math.floor(values.length/2)])/2
}
const suites=[suite(baseline),suite(repo)]
const results={}
for(const name of Object.keys(suites[0])){
 const samples=[[],[]],ratios=[],stats={maxScaledError:0}
 for(let i=-warmups;i<pairs;i++){
  const output=[],ms=[]
  for(const j of i%2?[1,0]:[0,1]){
   const start=performance.now()
   output[j]=suites[j][name]()
   ms[j]=performance.now()-start
   if(i>=0)samples[j].push(ms[j])
  }
  compare(output[0],output[1],stats,name)
  if(i>=0)ratios.push(ms[0]/ms[1])
 }
 results[name]={baselineMedianMs:median(samples[0]),currentMedianMs:median(samples[1]),
  medianPairedSpeedup:median(ratios),...stats,baselineMs:samples[0],currentMs:samples[1]}
}
console.log(JSON.stringify({node:process.version,baseline:path.basename(baseline),current:path.basename(repo),warmups,pairs,damSteps,results},null,2))
