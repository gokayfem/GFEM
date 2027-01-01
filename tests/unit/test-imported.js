"use strict"
const assert=require('node:assert/strict'),fs=require('node:fs')
const {runImported}=require('../../src/mesh/imported')
const runtime=require('../../src/solver/bridge')(fs.readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9*Math.max(1,Math.abs(b)),a+' != '+b)
// Three layers numbered in order 0,2,1 to force an improvement via RCM.
const X=[0,2,1].flatMap(x=>[[x,0,0],[x,1,0],[x,0,1],[x,1,1]])
const H=[[0,8,1,9,2,10,3,11],[8,4,9,5,10,6,11,7]]
const surfaces={Root:[[0,2,3,1]],Tip:[[4,5,7,6]],Bottom:[[0,1,9,8],[8,9,5,4]]}
const m={X,H,surfaces,regions:['A','B']}
const materials={A:[1000,0,0,0],B:[2000,0,0,0]}
const root={side:'Root',motion:[0,0,0]},supports=[root]
const loads=[{side:'Tip',params:[2,10,0,0,0,0,0]}]
function solve(options={},mesh=m){return runImported(runtime,mesh,{materials,supports,loads,...options})}
const s=solve()
assert.throws(()=>solve({hexI:'false'}),/hexI/)
assert.throws(()=>solve({gravity:[0,-9810,0]}),/gravity/)
assert.throws(()=>solve({loads:[{...loads[0],factor:2}]}),/factor/)
assert.throws(()=>solve({supports:[{...root,basis:[[1,0,0],[0,1,0],[0,0,1]]}]}),/basis/)
assert.ok(s.reordered&&s.bandwidth===24)
assert.deepEqual(s.m.H,H)
near(s.volume,2);near(s.energy,.075);near(s.reaction[0][0],-10)
near(s.applied[0].area,1);near(s.applied[0].center[0],2)
near(s.res,0);s.defect.forEach(x=>near(x,0))
s.vm.forEach(x=>near(x,10));s.sxx.forEach(x=>near(x,10))
X.forEach(([x],i)=>{
 near(s.U[i][0],[0,.01,.015][x]);near(s.U[i][1],0);near(s.U[i][2],0)
 near(s.f[i][0],x===2?2.5:0);near(s.R[i][0],x===0?-2.5:0)
})
const thermal=solve({loads:[],materials:{...materials,B:[2000,0,.001,0]}})
near(thermal.U[4][0],.001);assert.ok(thermal.energy>0) // Transverse expansion is restrained at the interface.
const stroke=solve({loads:[],supports:[root,{side:'Tip',motion:[.015,null,null]}]})
near(stroke.energy,s.energy);near(stroke.R[4][0],2.5)
for(const [mode,F,M] of [[0,-10,5],[1,10,-5],[2,10,-5],[3,10,-35],[4,0,0]]){
 const a=solve({loads:[{side:'Tip',params:[mode,10,0,0,0,3,0]}]})
 near(a.force[0][0],F);near(a.force[1][2],M);near(a.force[1][0],mode===4?10:0)
}
assert.throws(()=>solve({supports:[root,{side:'Bottom',motion:[1,null,null]}]}),/Conflicting/)
assert.throws(()=>solve({supports:[{side:'Root',motion:[0,null,null]}]}),/3 free rigid/)
assert.throws(()=>solve({materials:{A:materials.A}}),/material/)
assert.throws(()=>solve({loads:[{...loads[0],side:'toString'}]}),/surface/)
assert.throws(()=>solve({loads:[{side:'Tip',params:[2,NaN,0,0,0,0,0]}]}),/parameters/)
assert.throws(()=>solve({}, {...m,surfaces:{...surfaces,Tip:[[4,6,7,5]]}}),/outward/)
assert.throws(()=>solve({}, {...m,X:X.map(([x,y,z])=>[-x,y,z])}),/inverted/)
const separate={...m,X:[...X,...X.map(([x,y,z])=>[x+5,y,z])],H:[...H,...H.map(h=>h.map(i=>i+12))],regions:[...m.regions,...m.regions]}
assert.throws(()=>solve({},separate),/6 free rigid/)
console.log('Imported Hex8 tests passed')
