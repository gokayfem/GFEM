'use strict'
// node tests/benchmarks/bench-pcg.cjs [--wasm-only] > audit/pcg-timings.json
const os=require('node:os')
const assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks')
const {prepare,solve}=require('../../src/mechanics/elements')
const {create}=require('../../src/mesh/mesh-tools')
const warmups=2,runs=5
const median=values=>+values.sort((a,b)=>a-b)[Math.floor(values.length/2)].toFixed(4)
const report={platform:process.platform,arch:process.arch,node:process.version,cpu:os.cpus()[0].model,warmups,runs,
 model:'96 × 24 × 24 mm Hex8 beam, E=70000 MPa, nu=0.3, fixed at Xmin, total -100 N along Z distributed over Xmax.',
 timing:'Independent medians, milliseconds. Warm engine, parsed model, one RHS. Assembly includes topology, local stiffness, support checks, sparse graph and scatter. Direct numerical factorization and linear solve are separate. Solve includes reduced RHS and lifting. Total ends before stress recovery. Blood call timings include bridge overhead. Entry counts refer to lower CSC factor storage for sparse and original lower CSC for PCG. These are not peak-memory measurements.',
 accuracy:'Infinity norm of the difference divided by reference infinity norm. Reference is WebAssembly direct sparse on the same mesh. Results include a separate full solve with recovery. Free residual in N is independently recomputed from element forces.',
 cases:[]}
function beam(size){
 const model=create({size,boxes:[{id:'Beam',min:[0,0,0],max:[96,24,24]}]})
 model.supports=[{group:'Beam_Xmin',values:[0,0,0]}]
 model.loads=[{kind:'force',group:'Beam_Xmax',vector:[0,0,-100]}]
 return model
}
function error(a,b){
 assert.equal(a.length,b.length)
 let norm=0,err=0
 for(let i=0;i<a.length;i++){norm=Math.max(norm,Math.abs(b[i]));err=Math.max(err,Math.abs(a[i]-b[i]))}
 assert.ok(norm>0&&err/norm<1e-7,'Mismatch against direct sparse '+err/norm)
 return err/norm
}
function measure(rt,model){
 let factor=0
 const timer={call(name,...args){
  if(name!=='gfem_sparse_factor')return rt.call(name,...args)
  const start=performance.now()
  const status=rt.call(name,...args)
  factor+=performance.now()-start
  return status
 }}
 const start=performance.now(),c=prepare(model,timer)
 const A=c.build(c.cells.map(cell=>cell.local.k))
 const built=performance.now(),u=A.solve(c.f,c.d)
 const end=performance.now()
 assert.equal(A.info.method,model.solver)
 return {times:{assembly:built-start-factor,factor,solve:end-built,total:end-start},U:c.expand(u).flat()}
}
const wasm=require('../../src/models/model').getGFEM()
function benchmark(rt,backend){
 for(const size of [12,6,4]){
  const model=beam(size),reference=solve({...model,solver:'sparse'},wasm)
  const samples={sparse:[],pcg:[]}
  for(let i=-warmups;i<runs;i++){
   for(const solver of i%2?['sparse','pcg']:['pcg','sparse']){
    const {times,U}=measure(rt,{...model,solver})
    error(U,reference.U.flat())
    if(i>=0)samples[solver].push(times)
   }
  }
  for(const solver of ['sparse','pcg']){
   const r=solve({...model,solver},rt)
   const {entries,free,iterations,relativeResidual}=r.solver
   const median_ms={}
   for(const key of Object.keys(samples[solver][0]))median_ms[key]=median(samples[solver].map(row=>row[key]))
   const relativeError={displacement:error(r.U.flat(),reference.U.flat()),reaction:error(r.R.flat(),reference.R.flat()),
    energy:error([r.energy],[reference.energy]),stress:error(r.results.flatMap(a=>a.samples.flat()),reference.results.flatMap(a=>a.samples.flat()))}
   assert.ok(r.residual<1e-7&&(solver==='sparse'||relativeResidual<=1e-10))
   report.cases.push({backend,solver,size,elements:model.elements.length,dofs:r.nd,free,entries,iterations,relativeResidual,median_ms,
    freeResidualN:r.residual,energyNmm:r.energy,relativeError})
  }
 }
}
benchmark(wasm,'wasm')
if(!process.argv.includes('--wasm-only')){
 const native=require('../../src/solver/native-elements').makeNative()
 try{benchmark(native,'dll')}finally{native.close()}
}
console.log(JSON.stringify(report,null,2))
