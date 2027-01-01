'use strict'
const assert=require('node:assert/strict')
const {run}=require('../../src/print/deposition')
const input={layers:8,layer:0.2,seconds:4,nozzle:205,bed:60,air:25,diffusivity:0.1,alpha:70,length:100}
function near(a,b){assert(Math.abs(a-b)<1e-9,a+' versus '+b)}
const uniform=run({...input,bed:205,air:205})
near(uniform.bottom,205)
near(uniform.top,205)
near(uniform.bow,0)
near(uniform.contraction,0)
// One cell connects to both boundaries. Check its implicit decay exactly.
const single=run({...input,layers:1})
const bedRate=0.1/0.2/0.1,airRate=0.1/0.2/20.1
const equilibrium=(60*bedRate+25*airRate)/(bedRate+airRate)
const expected=equilibrium+(205-equilibrium)/(1+4*(bedRate+airRate)/8)**8
near(single.bottom,expected)
near(single.top,expected)
near(single.contraction,100*70e-6*(205-expected))
near(single.bow,0)
const result=run(input),long=run({...input,length:200})
assert(result.bottom>=25&&result.top>result.bottom&&result.top<=205)
assert(result.contraction>0&&result.bow>0)
near(long.contraction,result.contraction*2)
near(long.bow,result.bow*4)
const grouped=run({...input,layers:257})
assert.match(grouped.warning,/3 layers/)
assert(grouped.bottom>=25&&grouped.top<=205)
for(const change of [{layers:0},{layers:1.5},{seconds:-1},{layer:0},{air:NaN},{length:Infinity},{diffusivity:0},{alpha:-1}])
 assert.throws(()=>run({...input,...change}),RangeError)
