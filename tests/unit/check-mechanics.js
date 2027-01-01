'use strict'
const {solve,preset,entry,cycle}=require('../../src/models/model.js'),assert=require('node:assert/strict')
function close(x,y){if(Array.isArray(x))return x.forEach((a,i)=>close(a,y[i]))
 assert(Math.abs(x-y)<1e-7*Math.max(1,Math.abs(y)),x+' != '+y)}
let count=0
function test(title,fn){fn();console.log('PASS',++count,title)}
test('Pressure virtual work with independent surface integration',()=>{
 let s=solve(preset(0)),v=s.m.X.map((_,i)=>[Math.sin(i),0,Math.cos(3*i)])
 let discrete=s.f.reduce((sum,f,i)=>sum+f[0]*v[i][0]+f[2]*v[i][2],0),ref=0
 // Integrate p*(dz/dx*vx-vz) over projected x,y coordinates.
 let gauss=[.5-1/Math.sqrt(12),.5+1/Math.sqrt(12)]
 for(let i=0;i<8;i++)for(let j=0;j<2;j++){
  let k=i*9+j*3+2, slope=(s.m.X[k+9][2]-s.m.X[k][2])/15
  for(let x of gauss)for(let y of gauss){
   let weights=[(1-x)*(1-y),x*(1-y),(1-x)*y,x*y]
   ;[k,k+9,k+3,k+12].forEach((a,l)=>ref+=.5*15*20/4*weights[l]*(slope*v[a][0]-v[a][2]))
  }
 }
 close(discrete,ref)
})
test('Uniform extension and Poisson contraction',()=>{
 for(let n of [4,8,12,24,48,96]){
  let p={...preset(1),n},s=solve(p)
  s.m.X.forEach(([x,y,z],i)=>close(s.U[i],[x/7000,-.3*y/7000,-.3*z/7000]))
  s.vm.forEach(v=>close(v,10))
 }
})
test('Force vs traction; sign and magnitude',()=>{
 let p=preset(1),r=solve(p)
 p.loads=[entry('traction',1,10,0)]; close(solve(p).U,r.U)
 p.loads=[entry('pressure',1,-10)];close(solve(p).U,r.U)
})
test('Normal pressure across a bent surface',()=>{
 for(let n of [4,8,12,24,48,96]){
  let r=solve({...preset(0),n})
  close(r.force,[[0,0,-2400],[0,144000,0]])
  assert(r.applied[0].area>4800)
 }
})
test('Closed hydrostatic loading',()=>{
 let p=preset(1);p.loads=Array.from({length:6},(_,i)=>entry('pressure',i,4))
 let r=solve(p);close(r.force,[[0,0,0],[0,0,0]])
 r.vm.forEach(v=>close(v,0));r.sxx.forEach(v=>close(v,-4))
})
test('Remote force equals force plus couple under this distribution',()=>{
 let p=preset(2),r=solve(p)
 close(r.force,[[0,0,-500],[-15000,60000,0]])
 p.loads=[entry('total',1,-500,2),entry('couple',1,-15)]
 close(solve(p).U,r.U)
})
test('Pure couples on all six faces',()=>{
 for(let side=0;side<6;side++)for(let k=0;k<3;k++){
  let r=solve({...preset(0),n:4,loads:[entry('couple',side,10,k)]}),t=[0,0,0]
  t[k]=1e4;close(r.force,[[0,0,0],t])
 }
})
test('Gravity and mass',()=>{
 let p={...preset(0),loads:[],weight:true},g=9.80665*2700*120*40*24*1e-9
 close(solve(p).force,[[0,0,-g],[0,60*g,0]])
})
test('Thermal free expansion then axial lock, then imposed stroke',()=>{
 let p=preset(3);p.bc='slide'
 let s=solve(p);s.vm.forEach(v=>close(v,0))
 close(s.U.at(-1)[0],.1104)
 p.bc='stroke';s=solve(p);s.sxx.forEach(v=>close(v,-64.4))
 close(s.R.slice(0,9).reduce((a,r)=>a+r[0],0),61824)
 p.stroke=.1104;solve(p).vm.forEach(v=>close(v,0))
})
test('Change material stiffness',()=>{
 let p=preset(0),r=solve(p);p.E*=2
 close(solve(p).U,r.U.map(u=>u.map(x=>x/2)))
})
test('Overlap between support and loaded face',()=>{
 let p=preset(2);p.loads[0].side=0
 let r=solve(p);assert(r.shared.length>0);close(Math.max(...r.vm),0)
})
test('Swap anchored end and reverse pull',()=>{
 let p=preset(1);p.base=1;p.loads=[entry('total',0,-9600)]
 close(solve(p).U[4][0],-120/7000)
})
test('Blocked or invalid case',()=>{
 assert(solve(preset(4)).blocked)
 assert(solve({...preset(1),bc:'free'}).blocked)
 assert.throws(()=>solve({...preset(1),nu:.5}))
 assert.throws(()=>solve({...preset(1),E:null}))
 assert.throws(()=>solve({...preset(1),loads:[entry('total',1,NaN)]}))
})
test('All 64 masks of custom end restraints and imposed translation',()=>{
 for(let i=0;i<64;i++){
  let custom=Array.from({length:6},(_,k)=> i>>k&1 ? 0:null)
  let s=solve({...preset(1),bc:'custom',custom,n:4})
  // For two planar end faces spanning y,z, holding X on either face
  // also removes rotations around Y and Z. Holding Y and Z completes rank.
  assert.equal(!s.blocked,((i | (i>>3))&7)===7)
  for(let [tx,ty,tz,rx,ry,rz] of s.modes||[])s.m.X.forEach(([x,y,z],j)=>{
   let v=[tx+(ry*z-rz*y)/120,ty+(rz*x-rx*z)/120,tz+(rx*y-ry*x)/120]
   for(let d=0;d<3;d++)if(s.fix[3*j+d])close(v[d],0)
  })
 }
 let s=solve({...preset(1),bc:'custom',custom:[.01,null,0,null,-.02,null],loads:[]})
 s.U.forEach(v=>close(v,[.01,-.02,0]))
})
test('Uniaxial cyclic consistency and distinct reversal',()=>{
 let curves=[0,1].map(b=>{
  let c=cycle(200000,250,15000,.01,b),last=0
  for(let [e,s,p,q] of c){
   close(s,200000*(e-p));assert(q>=last&&Math.abs(s-b*15000*p)<250+(1-b)*15000*q+1e-8);last=q
  }
  return c
 })
 close(curves[0].slice(0,101),curves[1].slice(0,101))
 assert(Math.abs(curves[0][201][1]-curves[1][201][1])>100)
})


