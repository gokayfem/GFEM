// node tests/benchmarks/bench-contact.cjs <baseline directory>
'use strict'
const sourcePath=require('./source-path'),assert=require('node:assert/strict')
if(!process.argv[2])throw Error('Supply a baseline GFEM checkout to compare.')
const baseline=sourcePath(process.argv[2],'src/mechanics/elements.js')
const solvers=[require(baseline).solve,require('../../src/mechanics/elements').solve]
const make=require('../../src/models/contact-examples').hardPin
const results=[]
for(const name of ['lug-fine','lug-dense']){
 const model=make(require('../../examples/'+name+'.json')),timeMs=[[],[]]
 model.steps={factors:[1]}
 let base
 for(let k=-1;k<5;k++)for(const i of k%2?[0,1]:[1,0]){
  const start=performance.now(),r=solvers[i](model),ms=performance.now()-start
  if(k>=0)timeMs[i].push(+ms.toFixed(2))
  base??=r
  assert.deepEqual(r.U,base.U)
  assert.deepEqual(r.steps,base.steps)
  assert.deepEqual(r.R,base.R)
 }
 const medians=timeMs.map(t=>t.slice().sort((a,b)=>a-b)[2])
 results.push({name,free:base.solver.free,columns:base.steps.frames[0].contact.candidates,
    timeMs,medians,ratio:medians[0]/medians[1]})
}
console.log(JSON.stringify({platform:process.platform,node:process.version,versions:['0.6','0.7'],results},null,2))
