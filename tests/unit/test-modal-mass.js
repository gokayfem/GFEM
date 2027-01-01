'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {run}=require('../../src/studies/sparse-modes')
const {ccx,reference}=require('../../tools/validation/compare-modes.cjs')
function beam(nx){
 const m=require('../../src/models/modal-example')(nx)
 for(const e of m.elements)e.type='Hex8I'
 return m
}
const opt={hex8iMass:'dynamic'}
const m=beam(4),copy=structuredClone(m),result=run(m,opt)
assert.deepEqual(m,copy)
assert.equal(result.summary['Free coordinates'],60)
assert.equal(result.modes[0].internalShift.length,12)
assert.ok(result.summary['Mass orthogonality error']<1e-10)
for(const v of result.totalMass)assert.ok(Math.abs(v/(120*24*16*m.props.rho)-1)<1e-12)
assert.deepEqual(run(m),run(m,{hex8iMass:'nodal'}))
assert.throws(()=>run(m,{hex8iMass:'bad'}),/hex8iMass/)
assert.throws(()=>run({...m,inertia:[{node:7,mass:1}]},opt),/point inertia/)
assert.throws(()=>run(require('../../src/models/modal-example')(4),opt),/Hex8I cells/)
copy.nodes[4][0]+=.01
assert.throws(()=>run(copy,opt),/affine/)
const rotated=beam(4)
rotated.nodes=rotated.nodes.map(([x,y,z])=>[.6*x-.8*y,.8*x+.6*y,z])
run(rotated,opt).modes.forEach((a,i)=>assert.ok(Math.abs(a.frequency/result.modes[i].frequency-1)<1e-10))
const dot=(v,w)=>v.reduce((s,a,j)=>s+a*w[j],0)
const mac=(v,w)=>dot(v,w)**2/(dot(v,v)*dot(w,w))
const exe=process.argv[2]&&path.resolve(process.argv[2])
const cwd=exe&&fs.mkdtempSync(path.join(os.tmpdir(),'gfem-dynamic-'))
try{
 for(const nx of [4,8,16,32,64]){
  const model=beam(nx),count=nx===64?18:6
  const {modes}=run(model,{...opt,count,subspace:nx===64?48:16})
  if(nx===64)assert.ok(Math.abs(modes[5].frequency-9448.428)<.001)
  if(!exe&&nx>8)continue
  model.modal.count=count
  const ref=exe?reference(ccx(model,exe,cwd),model.nodes.length):
   require('../../docs/reports/modal-comparison.json').filter(a=>a.type==='Hex8I'&&a.nx===nx).map(a=>({hz:a.ccxHz}))
  assert.equal(ref.length,count)
  let maxError=0,minMAC=1
  modes.forEach(({frequency,U},i)=>{
   maxError=Math.max(maxError,Math.abs(frequency/ref[i].hz-1))
   if(!exe)return
   const u=U.flatMap(row=>row.slice(0,3)),scores=ref.map(({q})=>mac(u,q))
   assert.equal(scores.indexOf(Math.max(...scores)),i)
   minMAC=Math.min(minMAC,scores[i])
  })
  console.log(exe?{nx,count,maxError,minMAC}:{nx,count,maxError})
  assert.ok(maxError<1e-6&&minMAC>1-1e-8)
 }
}finally{
 if(cwd&&path.dirname(cwd)===path.resolve(os.tmpdir()))fs.rmSync(cwd,{recursive:true,force:true})
}
console.log('Dynamic Hex8I modal mass passed.')
