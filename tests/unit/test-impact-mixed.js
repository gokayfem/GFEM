'use strict'
const assert=require('node:assert/strict')
const impact=require('../../src/studies/impact-study')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const clone=x=>JSON.parse(JSON.stringify(x))
const {model,options}=impact.mixed()
require('../../src/project/contract')(model,require('../../src/mesh/shapes'))
require('../../src/mechanics/elements').inspect(model,rt)
const saved=clone({model,options})
const legacy=impact.multi().model
const uniform=clone(model)
for(const name of Object.keys(uniform.materials))uniform.materials[name]=legacy.props
const kinetic=8*.5*(1.5e-9*(5500**2+1400**2)+.8e-9*(4500**2+1400**2))
let reference
for(const backend of [undefined,rt]){
 const run=(m,changes={})=>impact.run(m,{...options,...changes},backend)
 const full=run(model),s=full.summary
 assert.ok(Math.abs(full.curves['Kinetic energy · N mm'][0][1]-kinetic)<1e-14)
 assert.ok(s.momentumError<1e-14&&s.angularError<1e-13&&s.maxEnergyError<2e-4)
 assert.ok(full.curves['Pair 1 normal · N'][80][1]>0&&full.curves['Pair 2 normal · N'][80][1]>0)
 if(reference)assert.ok(full.U.every((u,i)=>Math.hypot(...u.map((x,j)=>x-reference.U[i][j]))<1e-8))
 else reference=full
 const restart=clone(run(model,{pauseAfter:80}).checkpoint)
 assert.deepEqual(run(model,{restart}),full)
 const changed=clone(model)
 changed.materials.Second.nu=.21
 assert.throws(()=>run(changed,{restart}),/revision/)
 assert.throws(()=>run(uniform,{restart}),/revision/)
 assert.deepEqual(run(uniform),run(legacy))
 // Compare the same imposed stretch on two disconnected unit tetrahedra
 // against separate single-material runs on a common fixed time grid.
 const nodes=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]]
 const tet={type:'Tet4',nodes:[0,1,2,3]}
 const velocity=[[0,0,0],[1000,0,0],[0,0,0],[0,0,0]]
 const opts={velocity,duration:1e-6,maxDt:1e-7}
 const props={...model.materials.Striker,hyperelastic:true}
 const both=impact.run({nodes:[...nodes,...nodes.map(([x,y,z])=>[x+3,y,z])],props,
  materials:model.materials,elements:[tet,{type:'Tet4',nodes:[4,5,6,7],material:'Second'}]},
  {...opts,velocity:[...velocity,...velocity]},backend)
 for(const [index,p] of [props,model.materials.Second].entries()){
  const single=impact.run({nodes,elements:[tet],props:{...p,hyperelastic:true}},opts,backend)
  single.V.forEach((v,i)=>assert.ok(Math.hypot(...v.map((x,j)=>x-both.V[index*4+i][j]))<1e-8))
 }
 assert.ok(Math.abs(both.V[1][0]-both.V[5][0])>1)
}
assert.deepEqual({model,options},saved)
for(const p of [{E:0},{nu:.5},{rho:-1},{rho:undefined},{E:'5'},{plastic:true},{hyperelastic:false}]){
 const materials={...model.materials,Unused:{...model.materials.Target,...p}}
 assert.throws(()=>impact.run({...model,materials},options),/neo-Hookean|Unsupported/)
}
for(const name of ['constructor','Missing',null,1]){
 const m=clone(model)
 m.elements[0].material=name
 assert.throws(()=>impact.run(m,options),/Unknown Tet4 material/)
}
assert.throws(()=>impact.run({...model,materials:[]},options),/dictionary/)
console.log('Mixed impact passed mass, conservation, material response, validation, restart and Blood parity checks.')
