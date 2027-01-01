"use strict"
const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const {spawnSync} = require("node:child_process")
const makeNative = require("../../src/solver/native-elements")
const {solve, types} = require("../../src/mechanics/elements")
const example = require("../../src/models/element-examples")
const wasm = require("../../src/solver/bridge")(fs.readFileSync(path.join(__dirname,"../../native/gfem.wasm")))

let count = 0, maxScaledError = 0
function compare(a,b,label) {
  if (typeof b === "number") {
    assert(Number.isFinite(a) && Number.isFinite(b),label)
    const error = Math.abs(a-b)/Math.max(1,Math.abs(b))
    maxScaledError = Math.max(maxScaledError,error)
    assert(error < 1e-7, `${label}: DLL ${a}, WebAssembly ${b}`)
  } else if (b && typeof b === "object") {
    assert.deepEqual(Object.keys(a), Object.keys(b),label)
    for (const k of Object.keys(b)) compare(a[k],b[k],label+"."+k)
  } else assert.equal(a,b,label)
}

const rt = makeNative()
try {
  assert.throws(() => makeNative(), /active/)
  const k = Float64Array.of(4), fixed = new Uint32Array(1)
  assert.throws(() => rt.call("gfem_prepare",k,fixed,k.subarray()),/disjoint/)
  assert.throws(() => rt.call("gfem_prepare",k,k,k),/Uint32Array/)
  assert.throws(() => rt.call("gfem_prepare",k,new Uint32Array(2),k.slice()),/failed/)
  assert(types.Truss3,"Missing quadratic truss")
  const cantilever = require("../../src/models/modal-example")()
  compare(solve(cantilever,rt),solve(cantilever,wasm),"cantilever modes")
  count++
  const lug = require("../../examples/lug.json")
  const cases=require('../../src/models/contact-examples')
  for(const model of [{...cases.hardPin(require('../../examples/lug-local-2.json')),steps:{factors:[1]}},cases.twoLoads(),cases.hardPin(lug),{...cases.hardPin(lug),contact:{method:'hard',friction:.3}},require('../../src/models/slider')(),require('../../src/models/hertz')(0),lug,require("../../examples/tube.json"),require("../../examples/lug-fine.json"),
    {...require("../../src/models/advanced-examples").arm,solver:"multiplier"},...Object.values(require("../../src/models/advanced-examples")),require("../../src/models/pin-example")(lug),require("../../src/models/pin-example")(lug,true),require("../../examples/impact.json")]){
    compare(solve(model,rt),solve(model,wasm),model.name)
    count++
  }
  for (const type of [...Object.keys(types),"Mixed"]) {
    for (const mode of types[type]?.dim===2 ? ["stress","strain","axisym"] : ["stress"]) {
      const model = example(type,mode)
      compare(solve(model,rt),solve(model,wasm),type+"."+mode)
      count++
      const sparse = {...model,solver:"sparse"}
      compare(solve(sparse,rt),solve(sparse,wasm),type+"."+mode+".sparse")
      count++
    }
  }
  // Check all three B-bar variants under a high bulk modulus and a
  // prescribed free strain. Test stresses and energy alongside displacements.
  for (const [type,mode] of [["Hex8","stress"],["Quad4","strain"],["Quad4","axisym"]]) {
    const model = example(type,mode)
    Object.assign(model.props,{nu:0.49,eigen:0.0001,bbar:true})
    const native = solve(model,rt)
    compare(native,solve(model,wasm),type+"."+mode+".mean")
    // Uniform free strain and material imply constant hydrostatic stress
    // per element when the dilatation is averaged.
    for (const {samples} of native.results) {
      const traces = samples.map(([x,y,z]) => x+y+z)
      assert(Math.max(...traces)-Math.min(...traces)<1e-7)
    }
    count++
  }
  for (const type of ["Hex8I","Tet10","Quad8"]) {
    const model = example(type)
    model.props.nu = 0.3
    model.props.eigen = 0.00013
    model.supports[0].values[0] = -0.03
    compare(solve(model,rt),solve(model,wasm),type+".thermal")
    count++
  }
} finally {
  rt.close()
}
rt.close()
assert.throws(() => rt.call("gfem_prepare"), /closed/)

// Check CSV-independent JSON I/O and shutdown of a separate Windows process.
const root = fs.mkdtempSync(path.join(os.tmpdir(),"gfem-mixed-"))
const input = path.join(root,"case.json"), output = path.join(root,"result.json")
const run = () => spawnSync(process.execPath,
  [path.join(__dirname,"../../src/solver/native-elements.js"),input,output], {encoding:"utf8"})
try {
  const m = example("Mixed")
  fs.writeFileSync(input,JSON.stringify(m))
  const proc = run()
  assert.equal(proc.status,0,proc.error || proc.stderr)
  const json = fs.readFileSync(output,"utf8")
  const normalize = (_,v) => ArrayBuffer.isView(v) ? Array.from(v) : v
  compare(JSON.parse(json),JSON.parse(JSON.stringify(solve(m,wasm),normalize)),"CLI")
  assert.equal(run().status,1,"Must reject an existing result file")
  assert.equal(fs.readFileSync(output,"utf8"),json)
} finally {
  for (const file of [input,output]) if (fs.existsSync(file)) fs.unlinkSync(file)
  fs.rmdirSync(root)
}
console.log(`Native element library passed ${count} cases and CLI. Max scaled difference ${maxScaledError}.`)
