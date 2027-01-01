'use strict'
const assert=require('node:assert/strict')
const Shapes=require('../../src/mesh/shapes'),solid=require('../../src/mechanics/advanced-solids')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(process.argv[2]||require('node:path').join(__dirname,'../../native/gfem.wasm')))
const D=Float64Array
const near=(a,b,tol=2e-9)=>assert(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b)
function vector(a,b,tol){
 assert.equal(a.length,b.length)
 b.forEach((v,i)=>near(a[i],v,tol))
}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const mv=(A,x)=>x.map((_,i)=>dot(A.subarray(i*x.length,(i+1)*x.length),x))
const E=100,nu=.25,G=40,eigen=.002
const orthotropic=[E,E,E,nu,nu,nu,G,G,G,.6,-.8,0,.8,.6,0,0,0,1]
const neo={E,nu,hyperelastic:true},j2={E,nu,plastic:{yield:1,H:20}}
let count=0
for(const t of Object.values(Shapes).filter(t=>t.dim===3)){
 const X=t.nodes.map(([x,y,z])=>[2*x+.1*y,.3*z+y,1.2*z+.4*x+.03*x*y])
 const n=X.length*3,q=new D(t.quad.flatMap(([r,s,z,w])=>[w,...t.eval(r,s,z).flat()]))
 const iso=new D(n*n+n+1)
 rt.call('gfem_iso',new D(X.flat()),q,new D([0,E,nu,eigen,1]),new D(0),iso)
 for(const pr of [neo,j2,{orthotropic,eigen}]){
  const cell=solid(rt,t,X,pr)
  vector(cell.k,iso.subarray(0,n*n))
  near(cell.volume,iso.at(-1))
  if(pr.orthotropic){
   vector(cell.b,iso.subarray(n*n,-1))
   const free=X.flat().map(v=>v*eigen)
   vector(mv(cell.k,free),cell.b)
   near(cell.recover(free).energy,0)
  }else{
   vector(cell.b,new D(n))
   const u=X.flatMap(([x,y,z])=>[.07*y+.05*x,.04*z,-.01*x])
   const v=u.map((_,j)=>Math.sin(j+1)),h=2e-6
   const {force,k,output,history}=cell.response(u,null)
   const evalAt=a=>cell.response(u.map((x,i)=>x+a*v[i]),null)
   const plus=evalAt(h),minus=evalAt(-h)
   vector(plus.force.map((x,i)=>(x-minus.force[i])/(2*h)),mv(k,v),2e-7)
   const potential=({output:o})=>o.energy+(o.dissipation??0)
   near((potential(plus)-potential(minus))/(2*h),dot(force,v),2e-7)
   assert.equal(output.samples.length,t.quad.length)
   if(pr.plastic){
    const alpha=history[6]
    assert(alpha>0)
    near(output.dissipation,cell.volume*alpha)
    output.samples.forEach(s=>near(s[6],1+20*alpha))
    const old=Object.freeze(JSON.parse(JSON.stringify(history)))
    const unloaded=cell.response(u.map(x=>.97*x),old)
    vector(unloaded.history,history)
    near(unloaded.output.dissipation,output.dissipation)
    assert.throws(()=>cell.response(u,old.slice(1)),/history/)
   }
  }
 }
 count++
}
const t=Shapes.Hex8,X=t.nodes
const rubber=solid(rt,t,X,neo)
const rotation=rubber.response(X.flatMap(([x,y])=>[-y-x,x-y,0]))
near(rotation.output.energy,0)
vector(rotation.force,new D(24))
const stretch=rubber.response(X.flatMap(([x])=>[x,0,0]))
const lateral=20*Math.log(2)
stretch.output.samples.forEach(s=>vector(s,[60+lateral,lateral,lateral,0,0,0,60]))
assert.throws(()=>rubber.response(X.flatMap(([x])=>[-2*x,0,0])),/gfem_neo/)
for(const pr of [j2,neo])assert.throws(()=>solid(rt,t,X,{...pr,eigen}),/eigenstrain/)
const rotated=solid(rt,t,X,{orthotropic:[200,100,50,0,0,0,40,30,20,0,-1,0,1,0,0,0,0,1]})
const uniaxial=rotated.recover(X.flatMap(([,y])=>[0,.01*y,0]))
uniaxial.samples.forEach(s=>vector(s,[0,2,0,0,0,0,2]))
near(uniaxial.energy,.08)
console.log('Advanced solid checks passed for',count,'3D shapes.')
