'use strict'
const assert=require('node:assert/strict')
const t=require('../../src/mesh/shapes').Hex27,mixed=require('../../src/mechanics/mixed')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(process.argv[2]||require('node:path').join(__dirname,'../../native/gfem.wasm')))
const D=Float64Array,X=t.nodes,E=120,nu=.25,eigen=.002,bulk=80,mu=48
const near=(a,b,tol=2e-9)=>assert(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b)
function vector(a,b,tol){
 assert.equal(a.length,b.length)
 b.forEach((v,i)=>near(a[i],v,tol))
}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const mv=(A,x)=>x.map((_,i)=>dot(A.subarray(i*x.length,(i+1)*x.length),x))
const m=mixed(rt,t,X,{E,nu,eigen})
const u=X.flatMap(([x,y,z])=>[.01*x+.02*x*x+.03*y,-.005*y*y+.04*z,.015*z*z+.05*x])
const r=m.recover(u)
vector(r.pressure,[-.004*bulk,-.04*bulk,.01*bulk,-.03*bulk])
const q=new D(t.quad.flatMap(([r,s,z,w])=>[w,...t.eval(r,s,z).flat()]))
function full(u,nu,eigen=0){
 const out=new D(7*t.quad.length+1)
 rt.call('gfem_iso',new D(X.flat()),q,new D([0,E,nu,eigen,1]),new D(u),out)
 return out
}
// Linear divergence lies in P1, so all stresses agree with full integration.
vector([...r.samples.flat(),r.energy],full(u,nu,eigen))
// Nonconstant Jacobian couples pressure modes, while physical x remains xi.
const tapered=X.map(([x,y,z])=>[x,y*(1+.2*x),z*(1+.1*x)])
const taper=mixed(rt,t,tapered,{E,nu})
const linear=taper.recover(tapered.flatMap(([x])=>[.01*x*x,0,0]))
vector(linear.pressure,[0,-.02*bulk,0,0])
near(taper.volume,8*(1+.02/3))
for(const nodes of [X,X.map(([x,y,z])=>[2*x+.2*y+.15*y*z,y+.2*z+.1*x*y,z+.1*x*z])]){
 const cell=mixed(rt,t,nodes,{E,nu,eigen})
 const free=nodes.flat().map(x=>eigen*x)
 vector(mv(cell.k,free),cell.b)
 near(cell.recover(free).energy,0)
 const locked=cell.recover(new D(81)),p=3*bulk*eigen
 vector(locked.pressure,[p,0,0,0])
 for(const s of locked.samples)vector(s,[-p,-p,-p,0,0,0,0])
 near(locked.energy,cell.volume*p*p/(2*bulk))
 const shear=cell.recover(nodes.flatMap(([,y])=>[.03*y,0,0]))
 for(const s of shear.samples)vector(s,[-p,-p,-p,.03*mu,0,0,Math.sqrt(3)*.03*mu])
 const v=u.map((_,j)=>.01*Math.sin(1+j)),Kv=mv(cell.k,v)
 near(cell.recover(v).energy,.5*dot(v,Kv)-dot(cell.b,v)+locked.energy)
 for(let i=0;i<81;i++)for(let j=0;j<i;j++)assert.equal(cell.k[81*i+j],cell.k[81*j+i])
}
// Interpolate solenoidal [x(y^2-1/3), (y-y^3)/3, 0]. The cubic term
// vanishes at every node. Residual divergence y^2-1/3 is orthogonal to
// P1. Its mean square is 4/45. This tests a single mode, not convergence.
const mode=X.flatMap(([x,y])=>[x*(y*y-1/3),(y-y**3)/3,0])
for(const nu of [.25,.49,.4999,.4999999]){
 const cell=mixed(rt,t,X,{E,nu}),result=cell.recover(mode)
 const dev=8*E/(2*(1+nu))*(2/3*4/45+2/9)
 near(result.energy,dev)
 near(.5*dot(mode,mv(cell.k,mode)),dev,1e-8)
 vector(result.pressure,[0,0,0,0],1e-6)
 const all=full(mode,nu).at(-1)
 near(all,dev+4*E/(3*(1-2*nu))*4/45)
 console.log('nu',nu,'mixed energy',result.energy,'full energy',all)
}
assert.throws(()=>mixed(rt,t,X,{E,nu:.5}),/material/)
assert.throws(()=>mixed(rt,t,X.map(([x,y,z])=>[-x,y,z]),{E}),/Jacobian/)
console.log('Mixed Hex27 pressure, stress, thermal, distortion and locking-mode checks passed.')
