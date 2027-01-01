'use strict'
// node tests/unit/test-multilevel.js [build-dir] [--native] [--bench]
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {performance}=require('node:perf_hooks')
const {prepare,solve}=require('../../src/mechanics/elements')
const example=require('../../src/models/element-examples')
const args=process.argv.slice(2)
const base=args.find(v=>!v.startsWith('--'))||join(__dirname,'../../native')
const wasm=require('../../src/solver/bridge')(require('node:fs').readFileSync(join(base,'gfem.wasm')))
const methods=['pcg-mg','pcg-schwarz']
function beam(){
 const m=require('../../src/mesh/mesh-tools').create({size:6,boxes:[{id:'Beam',min:[0,0,0],max:[96,24,24]}]})
 m.supports=[{group:'Beam_Xmin',values:[0,0,0]}]
 m.loads=[{kind:'force',group:'Beam_Xmax',vector:[0,0,-100]}]
 return m
}
function compare(x,y,name){
 assert.equal(x.length,y.length)
 let err=0,norm=0
 for(let i=0;i<x.length;i++){
  err=Math.max(err,Math.abs(x[i]-y[i]))
  norm=Math.max(norm,Math.abs(y[i]))
 }
 assert.ok(err<=1e-7*norm,name+' max error '+err+' reference norm '+norm)
}
function parity(r,ref,solver){
 const info=r.solver
 assert.equal(info.method,'pcg')
 assert.equal(info.free,ref.solver.free)
 assert.ok(info.iterations>0&&info.relativeResidual>=0&&info.relativeResidual<=1e-10)
 if(solver!=='pcg'){
  assert.equal(info.preconditioner,solver.slice(4))
  assert.ok(info.extraEntries>0)
 }
 for(const key of ['U','R'])compare(r[key].flat(),ref[key].flat(),key)
 compare([r.energy],[ref.energy],'energy')
 const stress=v=>v.results.flatMap(e=>e.samples.flat())
 compare(stress(r),stress(ref),'stress')
 assert.ok(r.residual<1e-7)
}
// Reconstruct both sides on free DOFs using local element forces. This
// bypasses the assembled matrix, lifting routine and reported residual.
function checkResidual(c,rhs,d,x){
 const residual=rhs.slice(),lifted=rhs.slice()
 for(const {h,local} of c.cells)for(let i=0;i<h.length;i++){
  if(c.fixed[h[i]])continue
  for(let j=0;j<h.length;j++){
   const k=local.k[i*h.length+j]
   residual[h[i]]-=k*x[h[j]]
   if(c.fixed[h[j]])lifted[h[i]]-=k*d[h[j]]
  }
 }
 let a=0,b=0
 for(let i=0;i<c.n;i++){
  if(c.fixed[i])assert.equal(x[i],d[i])
  else {a+=residual[i]**2;b+=lifted[i]**2}
 }
 assert.ok(Math.sqrt(a/b)<1.2e-10,'free residual '+Math.sqrt(a/b))
}
function reuse(m,rt,solver){
 const c=prepare({...m,solver},rt),K=c.cells.map(cell=>cell.local.k)
 const A=c.build(K),rhs=c.f.slice(),u=A.solve(rhs,c.d),snapshot=u.slice()
 checkResidual(c,rhs,c.d,u)
 const B=c.build(K.map(k=>k.map(v=>2*v)))
 compare(B.solve(rhs,c.d).map(v=>2*v),snapshot,'doubled stiffness')
 const d=c.d.slice()
 d[c.fixed.indexOf(1)]=1e-4
 checkResidual(c,rhs,d,A.solve(rhs,d))
 for(const scale of [1e-190,-1e190]){
  const x=A.solve(rhs.map(v=>scale*v),c.d)
  compare(x.map(v=>v/scale),snapshot,'scaled load')
 }
 const zero=new Float64Array(c.n)
 assert.deepEqual(A.solve(zero,c.d),zero)
 assert.equal(A.info.iterations,0)
 assert.equal(A.info.relativeResidual,0)
 assert.deepEqual(A.solve(rhs,c.d),snapshot)
 assert.deepEqual(rhs,c.f)
 assert.deepEqual(u,snapshot)
}
function restrictions(rt,solver){
 const m={...example('Hex8'),solver,loads:[]}
 // Two fully fixed points still permit rotation about their common axis.
 assert.throws(()=>solve({...m,supports:[{nodes:[0,1],values:[0,0,0]}]},rt),/rigid motion/)
 const n=m.nodes.length
 m.nodes.push(...m.nodes.map(([x,y,z])=>[x,y+100,z]))
 m.elements.push(...m.elements.map(e=>({...e,nodes:e.nodes.map(i=>i+n)})))
 assert.throws(()=>solve(m,rt),/rigid motion/)
 for(const extra of [{steps:{factors:[1]}},{transient:{dt:.1,factors:[0,1]}},{props:{E:100,bbar:true}}])
  assert.throws(()=>solve({...example('Hex8'),solver,...extra},rt),/PCG/)
 assert.throws(()=>solve({...example('Beam2'),solver},rt),/PCG/)
}
function test(rt,backend){
 const m=beam(),ref=solve({...m,solver:'sparse'},wasm)
 const jacobi=solve({...m,solver:'pcg'},rt)
 parity(jacobi,ref,'pcg')
 for(const solver of methods){
  const r=solve({...m,solver},rt)
  parity(r,ref,solver)
  parity(r,jacobi,solver)
  if(solver==='pcg-mg')assert.ok(r.solver.levels>=3)
  else assert.ok(r.solver.subdomains>1&&r.solver.coarseDofs>0)
  reuse(m,rt,solver)
  restrictions(rt,solver)
  for(const type of ['Tet4','Hex8']){
   const small=example(type)
   small.supports[0].values[0]=1e-4
   parity(solve({...small,solver},rt),solve({...small,solver:'sparse'},wasm),solver)
  }
 }
 console.log(backend+' passed multigrid and Schwarz FE comparisons, residuals, reuse, scaling and restrictions.')
 if(args.includes('--bench')){
  // Median of five complete solves including assembly and stress recovery.
  const rows=[]
  for(const solver of ['sparse','pcg',...methods]){
   const model={...m,solver},times=[]
   let r
   for(let i=-2;i<5;i++){
    const start=performance.now()
    r=solve(model,rt)
    if(i>=0)times.push(performance.now()-start)
   }
   compare(r.U.flat(),ref.U.flat(),solver)
   const {free,iterations='-',relativeResidual='-'}=r.solver
   rows.push({backend,solver,elements:m.elements.length,free,iterations,relativeResidual,
    medianFullSolveMs:+times.sort((a,b)=>a-b)[2].toFixed(3)})
  }
  console.table(rows)
 }
}
test(wasm,'Wasm')
if(process.env.KOFFI_MODULE||args.includes('--native')){
 const native=require('../../src/solver/native-elements').makeNative(join(base,require('../../src/solver/native-elements').library))
 try{test(native,'Windows DLL')}finally{native.close()}
}
