'use strict'
const assert=require('node:assert/strict'),add=require('../../src/mechanics/obstacles'),lib=require('../../src/mechanics/elements')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(process.argv[2]||require('node:path').join(__dirname,'../../native/gfem.wasm')))
const near=(x,y,tol=1e-9)=>assert(Math.abs(x-y)<tol*Math.max(1,Math.abs(y)),x+' != '+y)
const plane={kind:'plane',group:'floor',origin:[0,0,-.01],normal:[0,0,2],penalty:100}
const pin={kind:'pin',group:'floor',origin:[0,0,-1],axis:[0,5,0],radius:1.1,penalty:100}
function cube(type='Hex8'){
 const t=lib.types[type],nodes=t.nodes.map(p=>p.map(x=>(1+x)/2))
 return {nodes,elements:[{type,nodes:nodes.map((_,i)=>i)}],props:{E:100,nu:0},
  groups:{floor:[t.faceNodes[0]],top:[t.faceNodes[5]]}}
}
function attach(o=pin,change=()=>{}){
 const m=cube('Hex20'),ctx=lib.topology(m),e=ctx.cells[0],local=e.local={
  k:new Float64Array(60*60),recover:()=>({samples:[],energy:0})}
 m.obstacles=[o]
 change(m,e)
 add({...ctx,m},ctx.bounds,(nc,n)=>{
  const t=lib.quadFace(nc,n)
  return t.quad.map(([r,s,z,w])=>[w,t.eval(r,s,z)])
 })
 return local.response
}
// Curved obstacle, quadratic trace, partial contact and free axial sliding.
const response=attach(),u=new Float64Array(60),q=response(u)
assert(q.output.contact.some(p=>p.gap>0)&&q.output.contact.some(p=>p.gap<0))
for(const p of q.output.contact){
 const [x,,z]=p.point,d=Math.hypot(x,z+1)
 near(p.gap,d-pin.radius)
 near(p.normal[0],x/d)
 near(p.reaction[1],0)
 near(p.reaction[2],p.pressure*p.area/d)
}
for(let i=0;i<u.length;i++){
 const h=1e-6
 u[i]=h
 const a=response(u)
 u[i]=-h
 const b=response(u)
 u[i]=0
 near((a.output.energy-b.output.energy)/(2*h),q.force[i],1e-7)
 q.force.forEach((_,j)=>near((a.force[j]-b.force[j])/(2*h),q.k[j*u.length+i],1e-7))
}
for(const patch of [{radius:0},{axis:[0,0,0]},{normal:[1,0,0]},{group:'absent'},{origin:[0,1]},{penalty:-1},{kind:'other'}])
 assert.throws(()=>attach({...pin,...patch}),/Obstacle/)
assert.throws(()=>attach(plane,m=>m.groups.floor[0]=[0,1,2,3]),/exterior/)
assert.throws(()=>attach(plane,m=>m.groups.floor.push(m.groups.floor[0])),/distinct/)
assert.throws(()=>attach(plane,(_,e)=>e.local.response=()=>{}),/linear 3D/)
// Unit cube with 0.01 clearance. Remaining 0.02 travel splits evenly
// between uniaxial compression and penetration at equal stiffness.
for(const type of ['Hex8','Hex20']){
 const m={...cube(type),obstacles:[plane],steps:{factors:[.2,1,.2,0,1]},
  supports:[{group:'top',values:[0,0,-.03]}]}
 const r=lib.solve(m,rt),e=r.results[0]
 near(r.steps.frames[2].U[0][2],-.006)
 near(r.steps.frames[3].U[0][2],0)
 near(r.U[0][2],-.02)
 near(r.R.reduce((s,a)=>s+a[2],0),-1)
 near(e.contact.reduce((s,p)=>s+p.reaction[2],0),1)
 near(e.contactEnergy,.005)
 near(r.energy,.01)
 for(const p of e.contact){near(p.gap,-.01);near(p.pressure,1)}
 assert.deepEqual(r.steps.checkpoint.history,[[]])
}
console.log('Rigid obstacle tests passed.')

