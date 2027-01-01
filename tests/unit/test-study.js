"use strict"
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {study}=require('../../tools/cli/study')
const X=Array.from({length:8},(_,i)=>[i&1,(i>>1)&1,i>>2])
const mesh={X,H:[[0,1,2,3,4,5,6,7]],regions:['Bar'],surfaces:{Root:[[0,4,6,2]],Tip:[[1,3,7,5]]}}
const config={materials:{Bar:[12,0,0,3]},supports:[{side:'Root',motion:[0,0,0]}],
 loads:[{side:'Tip',params:[2,14,0,0,0,0,0]},{side:'Root',params:[2,-2,0,0,0,0,0]}],
 dynamic:{steps:3,stride:1,dt:.5,curves:[[[0,0],[2,1],[3,0]],[[0,0],[1,1],[3,0]]]}}
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gfem-study-')),out=path.join(dir,'result')
const read=file=>fs.readFileSync(path.join(out,file),'utf8')
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' != '+y)
try{
 assert.throws(()=>study(mesh,{...config,dynamic:{...config.dynamic,curves:[[[0,1],[3,0]],config.dynamic.curves[1]]}},out),/knots/)
 assert.throws(()=>study(mesh,{...config,materials:{Bar:[12,0,.01,3]}},out),/eigenstrain/)
 assert.throws(()=>study(mesh,{...config,supports:[{side:'Root',motion:[1,0,0]}]},out),/homogeneous/)
 const result=study(mesh,config,out)
 assert.equal(result.frames,4)
 near(result.maxError_Nmm,0)
 assert.throws(()=>study(mesh,config,out),/already exists/)
 // First step Mff=1, Mfc=.5, Kff=12. a=7/(1+12/16)=4, v=1, u=.25.
 // R = .5*4 - 12*.25 - (-2) = 1 including directly applied support load.
 const row=read('balance.csv').split('\n')[2].split(',').map(Number)
 ;[1,.5,.875,.5,.375,0,0,1,0,0].forEach((x,i)=>near(row[i],x))
 const xml=read('step-1.vtu')
 for(const [name,value] of [['velocity_mm_s',1],['acceleration_mm_s2',4],['displacement_mm',.25]]){
  const field=xml.split('Name="'+name+'"')[1].split('>')[1].split('<')[0].split(' ')
  near(+field[3],value)
 }
 assert.ok(read('study.pvd').includes('timestep="1.5"'))
 assert.equal(study(mesh,{...config,dynamic:{...config.dynamic,stride:2}},path.join(dir,'sparse')).frames,3)
 console.log('Dynamic study tests passed')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
