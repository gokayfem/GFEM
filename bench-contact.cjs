// From the new source directory: node bench-contact.cjs PATH_TO_GFEM_0.6
'use strict'
const {resolve}=require('node:path'),assert=require('node:assert/strict')
const solvers=[require(resolve(process.argv[2],'elements.js')).solve,require('./elements').solve]
const make=require('./contact-examples').hardPin
const results=[]
for(const name of ['lug-fine','lug-dense']){
 const model=make(require('./examples/'+name+'.json')),timeMs=[[],[]]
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
