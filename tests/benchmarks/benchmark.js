// Median wall time for the entire model solve adapter, excluding render.
const old=require('../reference/mechanics.js'),now=require('../../src/models/model')
const {performance}=require('node:perf_hooks'),fs=require('node:fs')
console.log(process.version,require('node:os').cpus()[0].model)
let p={...old.preset(0),n:12}
let worst=0
for(let i=0;i<4;i++){
 let q={...old.preset(i),n:12,weight:true}
 let a=old.solve(q),b=now.solve(q)
 for(let key of ['U','R','sxx','vm']){
  let x=a[key].flat(),y=b[key].flat(),scale=Math.max(1,...x.map(Math.abs))
  worst=Math.max(worst,...x.map((z,j)=>Math.abs(z-y[j])/scale))
 }
}
if(worst>1e-7) throw Error('Reference mismatch '+worst)
console.log('max field difference / max(1, peak reference magnitude)',worst)
for(let [n,solver,desc] of [[12,old,'Original dense JS'],[12,now,'Blood banded Wasm'],[96,now,'Blood banded Wasm']]){
 for(let cached of [false,true]){
  const t=[]
  for(let i=0;i<38;i++){
    p.n=n
    p.E=cached?70:70+i*.01
    p.loads[0].val=.5+.001*i
    const start=performance.now()
    solver.solve(p)
    if(i>=7)t.push(performance.now()-start)
  }
  t.sort((a,b)=>a-b)
  console.log(desc,n*4,'cells',cached?'vary load':'vary material and load',t[15].toFixed(3),'ms median',t[29].toFixed(3),'ms p95')
 }
}
