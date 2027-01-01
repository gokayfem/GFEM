'use strict'
const assert=require('node:assert/strict')
const {solve,preset,entry}=require('../../src/models/model')
const elements=require('../../src/mechanics/elements')
const example=require('../../src/models/element-examples')
const close=(a,b)=>assert(Math.abs(a-b)<=1e-6+1e-9*Math.abs(b),a+' != '+b)
const vector=(a,b)=>b.forEach((v,i)=>close(a[i],v))

// These invalid inputs formerly returned the same balanced case as a plain pull.
const pull=preset(1)
for(const [patch,reason] of [
 [{gravity:[0,0,-9810]},/case\.gravity/],
 [{supports:[{side:1,values:[0,0,0]}]},/case\.supports/],
 [{loads:[{...pull.loads[0],moment:[0,0,100]}]},/loads\[0\]\.moment/],
 [{loads:[entry('total',1,9600,0,[0,10,0])]},/offset.*remote/],
 [{tip:{E:35,nu:.3,rho:2000,alpha:10,temp:50}},/tip\.temp/]
])assert.throws(()=>solve({...pull,...patch}),reason)
const bearing=preset(7)
bearing.loads[0].angle=null
assert.throws(()=>solve(bearing),/angle/)
const flange={...preset(10),n:4,holes:[false,false,false,false],bc:'custom',
 custom:[.1,null,null,0,0,0],loads:[]}
assert.throws(()=>solve(flange),/hole motion/)
flange.holes[0]=true
assert(solve(flange).energy>0)

// Independent wrench at the origin. The root load lands on the clamp.
// The thermal strain changes stress but contributes no external resultant.
const combined={...pull,bc:'clamp',weight:true,temp:12,loads:[
 entry('total',0,-100),entry('remote',1,9600,0,[0,10,0]),entry('couple',1,12,2),
 entry('pressure',5,1),entry('traction',1,1,1)
]}
const g=120*40*24*2700e-9*9.80665
for(const hexI of [false,true]){
 const s=solve({...combined,hexI})
 const F=[9500,960,-4800-g],M=[0,(4800+g)*60,960*120-9600*10+12000]
 vector(s.force[0],F);vector(s.force[1],M)
 vector(s.reaction[0],F.map(v=>-v));vector(s.reaction[1],M.map(v=>-v))
 assert(s.shared.length>0)
}
// Legacy editors can leave an inactive bearing angle on an ordinary force.
assert(!solve({...pull,loads:[{...pull.loads[0],angle:45}]}).blocked)

const hex=example('Hex8')
for(const values of [[null,null,null],[null,null,null,null,null,0]]){
 const m={...hex,supports:[...hex.supports,{nodes:[0],values}]}
 assert.throws(()=>elements.solve(m),/supports\[\d+\]\.values/)
}
const plane=example('Quad4','stress')
plane.supports[0].values=[0,0,0]
assert(Number.isFinite(elements.solve(plane).energy))
console.log('Static case fields, support targets, combined load wrench and Hex8/Hex8I reactions passed.')
