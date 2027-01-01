'use strict'
const assert=require('node:assert/strict')
const {preset,solve}=require('../../src/models/model')
const gfem=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const near=(a,b,scale=1)=>assert(Math.abs(a-b)<=2e-8*Math.max(scale,Math.abs(b)),a+' != '+b)
const vec=(a,b,scale=1)=>b.forEach((x,i)=>near(a[i],x,scale))
const f=x=>new Float64Array(x)

// Solve a single node with isotropic base stiffness K=2I and a rotated
// radial/tangential frame. This problem diagonalizes in that frame.
const rotate=(r,t,z)=>[.6*r-.8*t,.8*r+.6*t,z]
const bonded=[1,.6,.8,8,5,4,0]
const spring=[2,.6,.8,8,0,0,0]
function direct(a,load=[0,0,0],fix=[0,0,0],size=6){
 const k=f([2,0,0,2,0,0,2,0,0]),u=f(3),out=f(size)
 gfem.call('gfem_joint',k,new Uint32Array(fix),f(3),f(load),f(a),f(9),f(3),u,out)
 return {u,out}
}
const single=direct(bonded,rotate(10,7,18))
vec(single.u,rotate(1,1,3))
vec(single.out,rotate(-8,-5,-12))
near(single.out[3],(8+5+4*9)/2)
assert.equal(single.out[5],1)
// Both opening and closing transitions. Also check motion along the
// tangential and axial directions, which must remain frictionless.
for(const [offset,fr] of [[1,10],[-1,-10],[1,0],[-1,0]]){
 const {u,out}=direct([...spring.slice(0,6),offset],rotate(fr,4,6))
 const active=fr/2<offset
 const r=active?(fr+8*offset)/10:fr/2
 vec(u,rotate(r,2,3))
 vec(out,rotate(active?8*(offset-r):0,0,0))
 near(out[3],active?4*(offset-r)**2:0)
 assert.equal(out[5],+active)
}
const reject=(...args)=>assert.throws(()=>direct(...args),/gfem_joint failed/)
for(const [field,v] of [[0,3],[1,.7],[2,NaN],[3,-1],[3,0],[4,0],[5,0],[6,1]]){
 const a=bonded.slice();a[field]=v;reject(a)
}
reject([2,.6,.8,8,1,0,0])
reject([2,.6,.8,8,0,1,0])
reject(bonded.slice(1))
reject(bonded,[NaN,0,0])
reject(bonded,[0,0,0],[1,0,0])
reject(bonded,[0,0,0],[2,0,0])
reject(bonded,[0,0,0],[0,0,0],5)
console.log('Joint ABI, rotated stiffness and active set transitions passed')

// Independent checks on the discretized bores using the reference polygon
// perimeter and layer heights, without using the assembled joint stiffness.
function check(p){
 const s=solve(p),pin=p.bc==='pin'
 const bore=pin?1-p.base:p.base
 const [cx,r,h]=bore?[103,7,14]:[24,10,16]
 const [kr,kt,kz]=pin?[p.pin.stiff,0,0]:p.mount
 const dofs=new Set(s.ends[bore])
 assert.equal(dofs.size,12*p.n)
 assert.equal(s.joint.length,s.m.X.length*7)
 const force=[0,0,0],moment=[0,0,0],net=[0,0,0]
 let energy=0,active=0,work=0,peak=0,scale=1
 s.m.X.forEach(([x,y,z],i)=>{
  const [u,v,w]=s.U[i],R=s.R[i],F=s.f[i]
  const [fx,fy,fz]=F.map((q,j)=>q+R[j])
  force[0]+=fx;force[1]+=fy;force[2]+=fz
  moment[0]+=y*fz-z*fy;moment[1]+=z*fx-x*fz;moment[2]+=x*fy-y*fx
  work+=u*F[0]+v*F[1]+w*F[2]
  scale+=Math.hypot(...R)+Math.hypot(...F)
  if(!dofs.has(i)){
   assert.equal(s.joint[7*i],0)
   assert.equal(s.areas[i],0)
   assert.equal(s.pressure[i],0)
   return
  }
  const c=(x-cx)/r,t=y/r
  const area=2*r*Math.sin(Math.PI/(4*p.n))*h*(z===0?.5:.25)
  near(s.areas[i],area)
  const offset=pin?p.pin.dx*c+p.pin.dy*t-p.pin.gap:0
  vec(s.joint.subarray(7*i,7*i+7),[pin?2:1,c,t,kr*area,kt*area,kz*area,offset])
  const del=offset-(u*c+v*t),ur=pin?Math.max(0,del):del,ut=u*t-v*c
  const pressure=ur*kr,fr=pressure*area,ft=ut*kt*area
  vec(R,[c*fr-t*ft,t*fr+c*ft,-w*kz*area])
  if(pin){
   assert(c*R[0]+t*R[1]>=-1e-9)
   near(s.pressure[i],pressure)
  }
  R.forEach((a,j)=>net[j]+=a)
  if(!pin||del>0)active++
  peak=Math.max(peak,pressure)
  work+=fr*offset
  energy+=area*(kr*ur**2+kt*ut**2+kz*w**2)/2
 })
 vec(force,[0,0,0],scale)
 vec(moment,[0,0,0],120*scale)
 near(s.jointEnergy,energy)
 if(pin)near(s.penetration,peak/kr)
 // Homogeneous clamps and zero thermal strain. The active contact offset
 // contributes work even when the external nodal load vector vanishes.
 near(2*(s.energy+energy),work)
 assert.equal(s.active,active)
 assert(Number.isInteger(s.iterations)&&s.iterations>=0&&s.iterations<=32)
 return {s,net,peak}
}

const pin={...preset(8),n:4}
assert.equal(pin.bc,'pin')
const clamp={...preset(6),n:4},baseline=solve(clamp).energy
for(const [base,dx,dy] of [[0,.10,0],[0,-.10,0],[1,.04,-.06]]){
 const {s,peak,net}=check({...pin,base,pin:{...pin.pin,dx,dy}})
 assert(s.active>0 && s.active<12*pin.n)
 assert(peak>0 && dx*net[0]+dy*net[1]>0)
 if(!dy)near(net[1],0,Math.abs(net[0]))
 // The active tangent must not be reused as a plain clamp factor.
 near(solve(clamp).energy,baseline)
}
const open=check({...pin,pin:{...pin.pin,gap:.12}})
assert.equal(open.s.active,0)
near(open.peak,0)
near(open.s.energy,0)

const mount={...preset(11),n:4}
assert.equal(mount.bc,'bushing')
const soft=check(mount)
assert(soft.s.jointEnergy>0)
const stiff=check({...mount,mount:mount.mount.map(k=>k*2)})
assert(stiff.s.energy+stiff.s.jointEnergy<soft.s.energy+soft.s.jointEnergy)
console.log('Pin clearance, contact pressures, force and moment balance, and bushing energy passed')
