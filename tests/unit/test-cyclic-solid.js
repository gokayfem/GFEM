'use strict'
const assert=require('node:assert/strict'),study=require('../../src/studies/cyclic-solid')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(process.argv[2]||require('node:path').join(__dirname,'../../native/gfem.wasm')))
function near(x,y,t=1e-7){assert(Math.abs(x-y)<=t,x+' versus '+y)}
const {model,options}=study.example(),copy=structuredClone({model,options}),frames=[]
const r=study.run(model,options,rt,(i,end,get)=>{
 assert.equal(i,frames.length);assert.equal(end,96)
 frames.push(get().U)
})
assert.deepEqual({model,options},copy)
assert.equal(frames.length,97)
assert.deepEqual(r.U,frames.at(-1))
const {'Actuator force · N':force,'Displacement · mm':motion,'Stored energy · N·mm':stored,'Dissipated work · N·mm':loss,'Free residual · N':residual}=r.curves
assert.deepEqual(r.curves['Force loop · N'],motion.map(([j,x])=>[x,force[j][1]]))
// Independent one-dimensional consistency solution for free lateral faces.
// For uniaxial stress, Xxx-Xyy = C ep_xx, dp = |d ep_xx|.
const {E,nu,plastic:{yield:Y,H,C}}=model.props
let ep=0,p=0
for(const [j,x] of motion){
 const trial=E*(x/40-ep)-C*ep
 const dp=Math.max(0,Math.abs(trial)-Y-H*p)/(E+H+C)
 ep+=Math.sign(trial)*dp;p+=dp
 const stress=E*(x/40-ep)
 near(force[j][1],24*stress,1e-5)
 near(stored[j][1],480*(stress**2/E+C*ep**2+H*p**2),1e-6)
 near(loss[j][1],960*Y*p,1e-6)
 assert(residual[j][1]<1e-6)
 for(const i of options.nodes)near(frames[j][i][0],x)
 near(frames[j][19][1],6*(-nu*stress/E-ep/2))
}
assert(force.at(-1)[1]<-6500)
// Identical monotonic tangent. Earlier reverse flow with kinematic hardening.
const other=structuredClone(model)
other.props.plastic={yield:Y,H:H+C}
const iso=study.run(other,options,rt)
const {'Actuator force · N':isoF,'Dissipated work · N·mm':isoLoss}=iso.curves
for(let j=0;j<=24;j++)near(isoF[j][1],force[j][1])
assert(loss[30][1]>loss[24][1])
near(isoLoss[30][1],isoLoss[24][1])
// Non-proportional loading with all three shear planes. Hold history fixed
// while differentiating, then check consistency on the translated surface.
function update(e,h,c=C){
 const a=[E,nu,Y,H,...e,...h]
 if(c!==null)a.push(c)
 const y=new Float64Array(49)
 rt.call('gfem_j2',new Float64Array(a),y)
 return y
}
const a=[.003,-.001,.002,.006,-.004,.003],b=[-.004,.005,.002,.001,.003,-.006]
const zero=Array(7).fill(0)
assert.deepEqual(update(a,zero,0),update(a,zero,null))
assert.throws(()=>update(a,zero,-1),/gfem_j2/)
const h=update(a,zero).slice(42),y=update(b,h)
assert(y[48]>h[6])
const s=y.slice(0,6).map((v,i)=>v-C*(i<3?2:1)*y[42+i]/3)
near(Math.sqrt(((s[0]-s[1])**2+(s[1]-s[2])**2+(s[2]-s[0])**2)/2+
 3*(s[3]**2+s[4]**2+s[5]**2)),Y+H*y[48])
for(let j=0;j<6;j++){
 const at=d=>update(b.map((x,i)=>i===j?x+d:x),h),plus=at(1e-8),minus=at(-1e-8)
 for(let i=0;i<6;i++){
  near(y[6+6*i+j],y[6+6*j+i])
  near(y[6+6*i+j],(plus[i]-minus[i])/2e-8,1e-4)
 }
}
function reject(change,pattern){
 const {model:m,options:o}=study.example()
 change(m,o)
 assert.throws(()=>study.run(m,o,rt),pattern)
}
reject(m=>m.props.plastic.C=-1,/kinematic/)
reject(m=>delete m.props.plastic,/J2/)
reject((m,o)=>o.turns=[0,Infinity],/targets/)
reject((m,o)=>o.increments=0,/increments/)
reject((m,o)=>o.axis=3,/axis/)
reject((m,o)=>o.nodes=[0],/Conflicting/)
console.log('Cyclic J2 passed. Reversal, equilibrium, energy, dissipation and multiaxial tangent checked.')
