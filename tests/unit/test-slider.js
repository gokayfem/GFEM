'use strict'
const assert=require('node:assert/strict')
const slider=require('../../src/models/slider'),{solve}=require('../../src/mechanics/elements')
const dir=[.6,.8,0],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
function close(a,b,tol=2e-4){assert(Math.abs(a-b)<=tol,a+' differs from '+b)}
// nu=0 gives N=EA*compression/H=1000 N and Kt=GA/H=5000 N/mm.
// During stick the shear spring retains its previous extension. During
// slip it carries the applied load in excess of the Coulomb limit.
function verify(mu){
 const m=slider(),path=m.steps.loadFactors[0]
 m.contact.friction=mu
 const result=solve(m),frames=result.steps.frames
 assert.equal(frames.length,path.length)
 let x=0,work=0
 for(const [i,f] of frames.entries()){
  const force=750*path[i],limit=1000*mu
  const friction=Math.max(-limit,Math.min(limit,5000*x-force))
  const next=(force+friction)/5000,dx=next-x
  work-=friction*dx
  const c=f.contact
  close(c.frictionWork,work)
  close(c.faceMean[0].value,10)
  close(c.slidingArea+c.stickingArea,c.activeArea)
  assert(Math.abs(dx)>1e-8?c.slidingArea>0:c.stickingArea>0)
  for(const [d,t] of dir.entries()){
   close(c.friction[d],friction*t)
   close(c.reaction[d],friction*t+(d===2?1000:0))
   for(let n=0;n<4;n++)close(f.U[n][d],next*t,2e-8)
   const support=f.R.reduce((s,r)=>s+r[d],0)
   close(support+c.reaction[d]+force*t,0)
  }
  // Re-solve prefixes to inspect final sample output during both stick and slip.
  const part=slider()
  part.contact.friction=mu
  part.steps.factors.length=part.steps.loadFactors[0].length=i+1
  const p=(i===path.length-1?result:solve(part)).results[0].contact
  assert.equal(p.length,4)
  const total=[0,0,0]
  for(const q of p){
   const N=q.pressure*q.area
   assert(N>=0&&Math.hypot(...q.friction)<=mu*N+1e-5)
   close(dot(q.normal,q.friction),0)
   close(dot(q.normal,q.slip),0,2e-8)
   if(N>1e-4){
    assert.equal(q.status,Math.abs(dx)>1e-8?'slip':'stick')
    for(const [d,t] of dir.entries())close(q.slip[d],t*dx,2e-8)
    if(Math.abs(dx)>1e-8)close(dot(q.friction,q.slip),-mu*N*Math.abs(dx))
   }
   for(const d of [0,1,2]){
    close(q.reaction[d],N*q.normal[d]+q.friction[d])
    total[d]+=q.reaction[d]
   }
  }
  total.forEach((v,d)=>close(v,c.reaction[d]))
  x=next
 }
 if(mu===.3){close(x,-.09);close(work,81)}
 if(mu===1){close(x,0);close(work,0)}
 close(result.energy,.5*(1000*.1+5000*x*x))
}
verify(.3)
verify(1)
console.log('Coulomb slider passed diagonal stick, slip, reversal, force balance and dissipation')
