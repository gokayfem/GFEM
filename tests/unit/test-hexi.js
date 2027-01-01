"use strict"
const assert=require("node:assert/strict")
const {solve,preset}=require("../../src/models/model")
const gfem=require("../../src/solver/bridge")(require("node:fs").readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const h=Uint32Array.from([0,1,2,3,4,5,6,7])
const vec=a=>Float64Array.from(a)
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} vs ${b}`)
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)

function build(X,p,mode="_i"){
  const g=new Float64Array(mode?425:200),k=new Float64Array(576)
  const b=new Float64Array(24),mass=new Float64Array(576)
  gfem.call("gfem_build"+mode,vec(X.flat()),h,p,k,mass,b,g)
  return {k,b,mass,g,sample(u){
    const f=new Float64Array(24),s=new Float64Array(65)
    gfem.call("gfem_sample"+mode,h,p,g,u,f,s)
    for(let i=0;i<24;i++){
      let sum=-b[i]
      for(let j=0;j<24;j++)sum+=k[24*Math.max(i,j)+Math.abs(i-j)]*u[j]
      close(f[i],sum,2e-8)
    }
    return {f,s,energy:s[64]}
  }}
}

const E=70000,nu=.33,alpha=.001
const block=Array.from(h,i=>[(i&1)*12,((i>>1)&1)*2-1,(i>>2)*1.5-.75])
const warped=block.map(([x,y,z])=>[x+.4*z*y,y+.01*z*x,z+.013*x*y])
const material=vec([E,nu,alpha,2.7e-9])
const enhanced=build(warped,material),standard=build(warped,material,"")
assert.deepEqual(enhanced.mass,standard.mass)
assert.deepEqual(enhanced.b,standard.b)
assert.deepEqual(enhanced.g.slice(0,200),standard.g)

// Patch invariance includes nonzero shear and constant thermal strain.
for(const fn of [
  ([x,y,z])=>[alpha*x+.01*y,alpha*y-.01*x,alpha*z+.125],
  ([x,y,z])=>[.005*x+.003*y,.002*z-.004*y,.001*x-.007*z]
]){
  const u=vec(warped.flatMap(fn))
  const a=enhanced.sample(u),b=standard.sample(u)
  a.s.forEach((x,i)=>close(x,b.s[i]))
  a.f.forEach((x,i)=>close(x,b.f[i]))
}
// Arbitrary motion tests condensation and energy including the thermal term.
const arbitrary=vec(Array.from({length:24},(_,i)=>.005*Math.sin(i)))
const a=enhanced.sample(arbitrary),base=enhanced.sample(new Float64Array(24))
close(a.energy,base.energy+.5*(dot(arbitrary,a.f)-dot(arbitrary,enhanced.b)))
assert(a.energy<standard.sample(arbitrary).energy)

// Pure bending with Poisson contraction. All artificial transverse and
// shear stresses should disappear even in this single elongated brick.
const curvature=.0001
const u=vec(block.flatMap(([x,y,z])=>[
  -curvature*x*y,curvature*(x*x+nu*(y*y-z*z))/2,nu*curvature*y*z]))
const bent=build(block,vec([E,nu,0,1])).sample(u)
for(let q=0;q<8;q++){
  const y=(q&2?1:-1)/Math.sqrt(3)
  close(bent.s[8*q],-E*curvature*y)
  for(let i=1;i<=5;i++)close(bent.s[8*q+i],0)
}
close(bent.energy,E*curvature**2*(12*2*1.5)/6)
assert.throws(()=>build(block.slice().reverse(),material),/gfem_build_i failed/)
assert.throws(()=>gfem.call("gfem_sample_i",h,material,standard.g,u,
  new Float64Array(24),new Float64Array(65)),/gfem_sample_i failed/)

for(const id of [1,2,3,7,8,9,10,11]){
  const p={...preset(id),n:4}
  const standard=solve(p),a=solve({...p,hexI:true})
  assert(!a.blocked&&a.energy>0&&a.res<1e-6)
  if(id===1||id===3)close(a.energy,standard.energy)
  if(id===2){
    assert(a.energy>1.1*standard.energy,"Expected softer response to bending")
    close(solve(p).energy,standard.energy)
  }
}
console.log("Hex8I warped patch, thermal strain, energy, bending and static examples passed.")
