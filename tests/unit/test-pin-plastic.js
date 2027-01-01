'use strict'
const assert=require('node:assert/strict'),lib=require('../../src/mechanics/elements')
const add=require('../../src/mechanics/obstacles'),solid=require('../../src/mechanics/advanced-solids')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(process.argv[2]||require('node:path').join(__dirname,'../../native/gfem.wasm')))
const near=(x,y,tol=1e-9)=>assert(Math.abs(x-y)<tol*Math.max(1,Math.abs(y)),x+' != '+y)
const t=lib.types.Hex8,nodes=t.nodes.map(p=>p.map(x=>(1+x)/2)),ids=nodes.map((_,i)=>i)
const E=100,H=20,Y=1,penalty=100
const model={nodes,elements:[{type:'Hex8',nodes:ids}],props:{E,nu:.25,plastic:{yield:Y,H}},
 groups:{floor:[t.faceNodes[0]],top:[t.faceNodes[5]]},
 obstacles:[{kind:'plane',group:'floor',origin:[0,0,0],normal:[0,0,1],penalty}],
 supports:[{nodes:ids.filter(i=>!nodes[i][0]),values:[0]},
  {nodes:ids.filter(i=>!nodes[i][1]),values:[null,0]},
  {group:'top',values:[null,null,-.001]}]}
const run=(factors,restart)=>lib.solve({...model,steps:{factors,...(restart?{restart}:{})}},rt)
// Unit cube in uniaxial compression with free lateral expansion. Travel
// equals p/E + alpha + p/penalty. During yielding p = Y + H*alpha.
function verify(r,p,alpha,gap=-p/penalty){
 const e=r.results[0],history=r.steps.checkpoint.history[0]
 near(r.R.reduce((s,v)=>s+v[2],0),-p)
 near(e.contact.reduce((s,v)=>s+v.reaction[2],0),p)
 for(const q of e.contact){near(q.pressure,p);near(q.gap,gap)}
 near(e.contactEnergy,p*p/(2*penalty))
 near(e.dissipation,Y*alpha)
 near(r.energy,e.contactEnergy+p*p/(2*E)+H*alpha*alpha/2)
 assert.equal(history.length,7*t.quad.length)
 e.samples.forEach((s,j)=>{
  ;[0,0,-p,0,0,0,p].forEach((v,i)=>near(s[i],v))
  ;[alpha/2,alpha/2,-alpha,0,0,0,alpha].forEach((v,i)=>near(history[7*j+i],v))
 })
}
verify(run([0,10]),.5,0)
const peak=run([0,10,34])
verify(peak,1.2,.01)
const restart=JSON.parse(JSON.stringify(peak.steps.checkpoint))
const unload=run([22],restart)
verify(unload,.6,.01)
assert.deepEqual(unload.steps.checkpoint,run([0,10,34,22]).steps.checkpoint)
verify(run([5],unload.steps.checkpoint),0,.01,.005)
assert.throws(()=>lib.solve({...model,props:{E,nu:.25,hyperelastic:true},steps:{factors:[1]}},rt),/Obstacle/)

// Curved pin with partial contact. Differentiate the complete incremental
// potential and residual at fixed committed history during renewed plastic flow.
const m={...model,obstacles:[{kind:'pin',group:'floor',origin:[0,0,-1],axis:[0,1,0],radius:1.1,penalty}]}
const ctx=lib.topology(m),cell=ctx.cells[0]
cell.local=solid(rt,t,nodes,cell.pr)
add({...ctx,m},ctx.bounds,(nc,n)=>{
 const face=lib.quadFace(nc,n)
 return face.quad.map(([r,s,z,w])=>[w,face.eval(r,s,z)])
})
const old=Object.freeze(restart.history[0]),u=nodes.flatMap(([x,y,z])=>[.01*x,.01*y,-.04*z])
const trial=v=>cell.local.response(v,old),q=trial(u),h=1e-6
assert(q.history[6]>old[6])
assert(q.output.contact.some(p=>p.gap>0)&&q.output.contact.some(p=>p.gap<0))
const potential=({output:o})=>o.energy+o.dissipation
for(let i=0;i<u.length;i++){
 const at=a=>trial(u.map((v,j)=>i===j?v+a:v)),a=at(h),b=at(-h)
 near((potential(a)-potential(b))/(2*h),q.force[i],1e-7)
 q.force.forEach((_,j)=>near((a.force[j]-b.force[j])/(2*h),q.k[j*u.length+i],1e-7))
}
console.log('J2 contact tests passed.')
