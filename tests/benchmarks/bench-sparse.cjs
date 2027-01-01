"use strict"
// node tests/benchmarks/bench-sparse.cjs [--wasm-only] > sparse-performance.json
const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const {performance} = require("node:perf_hooks")
const {solve} = require("../../src/mechanics/elements")
const coarse = require("../../examples/lug.json")
const fine = require("../../examples/lug-fine.json")
const warmups = 2, runs = 7
const phases = {
  gfem_scatter:"scatter",
  gfem_prepare:"factor", gfem_sparse_factor:"factor",
  gfem_rhs:"rhs", gfem_sparse_solve:"rhs"
}
const median = xs => +xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)].toFixed(4)

function measure(rt, backend, mesh, model, solver) {
  const input = {...model, solver}
  let times, result
  const timed = {...rt, call(name,...args) {
    const phase = phases[name]
    if (!phase) return rt.call(name,...args)
    const start = performance.now()
    const status = rt.call(name,...args)
    times[phase] = (times[phase] ?? 0) + performance.now()-start
    return status
  }}
  const samples = []
  for (let i=-warmups; i<runs; ++i) {
    times = {}
    const start = performance.now()
    result = solve(input,timed)
    times.whole = performance.now()-start
    assert.equal(result.solver.method,solver)
    assert(times.factor>0 && times.rhs>0)
    if (solver==="sparse") assert(times.scatter>0)
    const expected = model===fine ? 95.44003388604543 : 94.65711631330589
    assert(Math.abs(result.energy-expected)<1e-8 && result.residual<1e-7)
    if (i>=0) samples.push(times)
  }
  const {entries,free} = result.solver
  const median_ms = {}
  for (const phase of ["whole","scatter","factor","rhs"])
    median_ms[phase] = phase in times ? median(samples.map(t=>t[phase])) : null
  return {backend,mesh,solver,elements:model.elements.length,dofs:result.nd,free,
    factor_entries:entries,factor_values_bytes:8*entries,
    factor_structure_bytes:solver==="sparse"?4*(entries+free+1):0,median_ms}
}

const report = {
  node:process.version, platform:process.platform, arch:process.arch, cpu:os.cpus()[0].model,
  warmups,runs,
  timing:"Independent medians in ms. Each solve starts from a parsed model and a warm runtime, rebuilds the system and recovers stresses. Blood call times include bridge overhead and transfers. Band assembly runs in JS so its scatter time is null. RHS measures only the Blood solve call.",
  storage:"One numeric factor plus its CSC row indices and column pointers where applicable. Excludes the assembled matrix, permutation, graph, element data, runtime copies and work buffers. These counts do not measure peak memory.",
  cases:[]
}
function benchmark(rt,backend) {
  assert.throws(()=>solve({...fine,solver:"band"},rt),/Band solver capacity/)
  report.cases.push(measure(rt,backend,"lug.json",coarse,"band"),
    measure(rt,backend,"lug.json",coarse,"sparse"),
    {backend,mesh:"lug-fine.json",solver:"band",status:"exceeds band capacity"},
    measure(rt,backend,"lug-fine.json",fine,"sparse"))
}
benchmark(require("../../src/solver/bridge")(fs.readFileSync(path.join(__dirname,"../../native/gfem.wasm"))),"wasm")
if (!process.argv.includes("--wasm-only")) {
  const native = require("../../src/solver/native-elements")()
  try { benchmark(native,"dll") } finally { native.close() }
}
console.log(JSON.stringify(report,null,2))
