'use strict'
const assert=require('node:assert/strict')
const {topology}=require('../../src/mechanics/elements')
const mass=require('../../src/solver/member-mass')
const rho=7.85e-9,thickness=2,L=5,width=2,height=3,m=rho*L*width*height
const close=(a,b)=>assert.ok(Math.abs(a-b)<2e-12*Math.max(Math.abs(b),rho),a+' != '+b)
function matrix(type,points,extra={}){
 const nodes=points.slice().reverse(),props={E:200000,rho,thickness,width,height,...extra}
 const {cells:[c]}=topology({nodes,props,elements:[{type,nodes:nodes.map((_,i)=>nodes.length-1-i)}]})
 c.local=c.t.make(points,props)
 const M=mass(c,nodes),n=points.length*c.dofs.length
 assert.equal(M.length,n*n)
 assert.deepEqual(M,mass({...c,local:undefined},nodes))
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)assert.equal(M[i*n+j],M[j*n+i])
 return {M,energy(f){
  const v=points.flatMap(x=>{const a=f(x);return c.dofs.map(k=>a[k])})
  return v.reduce((sum,a,i)=>sum+a*v.reduce((s,b,j)=>s+b*M[n*i+j],0),0)
 }}
}
const bar=[[0,0,0],[3,4,0]],straight=[[0,0,0],[L,0,0]]
for(const type of ['Frame2','Beam2','BeamT2']){
 const {energy}=matrix(type,bar,{ref:[-.8,.6,0]})
 const rotary=type==='BeamT2'
 close(energy(()=>[2,-3,0,0,0,0]),13*m)
 close(energy(([x,y])=>[-y,x,0,0,0,1]),m*(L*L/3+(rotary?width**2/12:0)))
 if(type!=='Frame2'){
  close(energy(()=>[0,0,0,.6,.8,0]),m*(width**2+height**2)/12)
  close(energy(([x,y])=>[0,0,-.6*x-.8*y,-.8,.6,0]),m*(L*L/3+(rotary?height**2/12:0)))
 }
 const {M}=matrix(type,straight),n=type==='Frame2'?6:12
 close(M[0],m/3)
 close(M[n/2],m/6)
 if(!rotary){
  close(M[n+1],m*156/420)
  close(M[n+n/2-1],m*22*L/420)
  close(M[n+n-1],-m*13*L/420)
  close(M[n*n-1],m*4*L*L/420)
 }else{
  // Unit end displacement. Integrate [s+q(3s²-2s³-s)]² and
  // [6q*s*(1-s)/L]² with q=1/(1+phi).
  const q=1/(1+2*1.3*width**2/((5/6)*L*L))
  close(M[7*12+7],m*(1/3+q/30+q*q/210+width**2*q*q/(10*L*L)))
  // Equal end translations fixed, opposite end slopes: parabolic
  // deflection L*s*(1-s) and a linear, shear-free rotation 1-2*s.
  close(matrix(type,straight).energy(([x])=>[0,0,0,0,0,1-2*x/L]),m*(L*L/30+width**2/36))
 }
 for(const bad of [undefined,-1,NaN,'1'])assert.throws(()=>matrix(type,bar,{rho:bad}),/rho/)
 assert.ok(matrix(type,bar,{rho:0}).M.every(v=>v===0))
}
for(const type of ['Shell3','Shell4']){
 const tri=type==='Shell3',points=[[0,0,0],[4,0,0],...(tri?[]:[[4,3,0]]),[0,3,0]]
 const total=rho*thickness*(tri?6:12)
 for(const rotate of [v=>v,([x,y,z])=>[.6*x-.8*z,y,.8*x+.6*z]]){
  const {energy}=matrix(type,points.map(rotate)),axis=rotate([1,0,0])
  close(energy(()=>[1,-2,3,0,0,0]),14*total)
  close(energy(()=>[0,0,0,...rotate([0,0,1])]),0)
  close(energy(([,y])=>[...rotate([0,0,y]),...rotate([1,0,0])]),total*(9/(tri?6:3)+thickness**2/12))
  close(energy(([x,y,z])=>[...rotate([-y,axis[0]*x+axis[2]*z,0]),...rotate([0,0,1])]),total*25/(tri?6:3))
 }
}
console.log('Member mass symmetry, Hermite coefficients, rigid motion and drilling checks passed.')


