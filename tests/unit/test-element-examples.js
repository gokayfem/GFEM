'use strict'
const assert=require('node:assert/strict')
const example=require('../../src/models/element-examples')
const {solve}=require('../../src/mechanics/elements')
const shapes=require('../../src/mesh/shapes'),structures=require('../../src/solver/structural')
const close=(v,exact,tol=1e-8)=>assert(Math.abs(v-exact)<tol*Math.max(1,Math.abs(exact)),v+' != '+exact)
let checked=0
function run(t,mode){
 const m=JSON.parse(JSON.stringify(example(t,mode)))
 const s=solve(m)
 assert(s.energy>0)
 const work=s.U.reduce((sum,u,i)=>sum+u.reduce((a,v,j)=>a+v*s.f[i][j],0),0)
 close(work,2*s.energy)
 checked++
 return [m,s]
}
for(const t of [...Object.keys(shapes),'Hex8I']){
 const shape=t==='Hex8I'?shapes.Hex8:shapes[t]
 for(const mode of shape.dim===2?['stress','strain','axisym']:['stress']){
  const [m,s]=run(t,mode)
  if(mode==='axisym'){
   m.nodes.forEach(([,y],i)=>{
    close(s.U[i][0],0)
    close(s.U[i][1],.001*y)
   })
   close(s.f.reduce((a,f)=>a+f[1],0),Math.PI*(36**2-12**2)*70)
   s.results.forEach(e=>e.samples.forEach(q=>close(q[6],70)))
   continue
  }
  const depth=shape.dim===3?2:1
  close(s.f.reduce((a,f)=>a+f[0],0),0)
  close(s.f.reduce((a,f,i)=>a+f[0]*m.nodes[i][depth],0),-44800)
  close(s.R.reduce((a,f,i)=>a+f[0]*m.nodes[i][depth],0),44800)
  if(shape.order===2||t==='Hex8I'){
   const k=.2/120**2
   m.nodes.forEach((p,i)=>{
    close(s.U[i][0],-k*p[0]*p[depth])
    close(s.U[i][depth],k*p[0]**2/2)
    if(shape.dim===3)close(s.U[i][1],0)
   })
   close(s.energy,.5*44800*k*120)
  }else if(t==='Hex8'||t==='Quad4'){
   // Uniform, nu=0, constant bending. Extra fully integrated shear energy
   // gives a stiffness multiplier of 1+0.5*(cell length / beam height)^2.
   for(const i of m.groups.Tip.flat())close(s.U[i][depth],.1/(1+.5*(30/24)**2))
  }else assert(s.energy<.5*44800*.2/120)
 }
}
for(const t of [...Object.keys(structures),'Mixed']){
 const [m,s]=run(t)
 if(t==='Beam2'||t==='BeamT2')close(s.U[4][2],t==='Beam2'?.1:.10312)
 else if(t==='Frame2')close(s.U[4][1],.1)
 else if(t==='Bushing2'){close(s.U[1][1],.2);close(s.U[1][5],.01)}
 else if(t==='Spring2'||t==='Ground1'){
  close(s.U[2][0],t==='Spring2'?.1:.15)
  for(const e of s.results){
   close(e.resultants[0].force,50)
   assert.deepEqual(e.samples,[])
  }
 }else if(t==='Truss2'){
  close(s.R[0][1],500)
  close(s.R[4][1],500)
 }else if(t==='Truss3'){
  close(s.U[1][0],.060)
  close(s.U[2][0],.045)
  close(s.R[0][0],-4200)
  close(s.energy,84)
  close(s.results[0].samples[0][0],70)
  close(s.results[0].samples[1][0],0)
  close(s.results[0].peak,70)
  m.supports[1].nodes=[1]
  assert.throws(()=>solve(m),/singular|free|mechanism/i)
 }else if(t==='Shell3'||t==='Shell4'){
  m.nodes.forEach(([x],i)=>close(s.U[i][2],.1*(x/120)**2))
 }else if(t.startsWith('Mem')){
  m.nodes.forEach(([x],i)=>close(s.U[i][0],.001*x))
  for(const e of s.results){
   for(const q of e.samples)close(q[6],70)
   for(const r of e.resultants)close(r.N[0],140)
  }
  // Dropping the out-of-plane restraints must leave a mechanism.
  m.supports.pop()
  assert.throws(()=>solve(m),/singular|free|mechanism/i)
 }else{
  const energy=s.energy
  // Adding a positive axial brace stiffness reduces compliance.
  m.elements.pop()
  m.supports.pop()
  m.supports[0].values[2]=null
  assert(solve(m).energy>energy)
 }
}
assert.equal(checked,43)
console.log(checked+' element examples passed')
