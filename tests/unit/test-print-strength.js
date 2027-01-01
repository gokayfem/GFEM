'use strict'
const assert=require('node:assert/strict')
const {check,rank}=require('../../src/print/strength')
const limits={normal:10,shear:5}
const samples=[[100,100,-10,100,-3,4],[0,0,12,0,0,-8]]
assert.deepEqual(check(samples,'+Z',limits),{
 index:1,ratio:2,tension:12,shear:8,ratios:[1,2]
})
const mixed=[[2,-9,6,-3,4,0]]
for(const [axis,tension,shear] of [['X',2,3],['Y',0,5],['Z',6,4]]){
 const result=check(mixed,'+'+axis,limits)
 assert.deepEqual(check(mixed,'-'+axis,limits),result)
 assert.equal(result.tension,tension)
 assert.equal(result.shear,shear)
}
const loads=[[10,4,2,0,0,0],[1,3,8,0,0,0]]
const ranked=rank(loads,limits)
assert.deepEqual(ranked.map(p=>p.up),['+Y','+Z','+X'])
for(const {up,...result} of ranked)assert.deepEqual(result,check(loads,up,limits))
const compressed=[[-1,-2,-3,0,0,0],[-4,-5,-6,0,0,0]]
assert.deepEqual(check(compressed,'+X',limits),{
 index:0,ratio:0,tension:0,shear:0,ratios:[0,0]
})
assert.deepEqual(rank(compressed,limits).map(p=>p.up),['+X','+Y','+Z'])
for(const bad of [[],[[]],Array(1),[Array(6)],[[NaN,0,0,0,0,0]]])
 assert.throws(()=>check(bad,'+Z',limits))
for(const bad of [0,-1,Infinity,NaN,'5']){
 assert.throws(()=>rank(samples,{...limits,normal:bad}))
 assert.throws(()=>rank(samples,{...limits,shear:bad}))
}
assert.throws(()=>check(samples,'Z',limits))
