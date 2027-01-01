"use strict"
const fs = require("node:fs")
const path = require("node:path")

// Explicit allowlist from gfem.h. Uppercase D marks exclusive mutable
// storage. Every slice crosses the C boundary as pointer, size_t.
const signatures = {
  gfem_build_i: "dudDDDD",
  gfem_sample_i: "udddDD",
  gfem_iso: "ddddD",
  gfem_bushing:"dddD",
    gfem_j2:"dD",
    gfem_ortho:"ddD",
    gfem_neo:"dD",
    gfem_pivot:"DD",
    gfem_sph_density:"duudD",
    gfem_sph_neighbors:"ddUUU",
    gfem_sph_pressure:"duuddDD",
    gfem_sph_project:"duuddDD",
    gfem_orient:"duuudD",
    gfem_position:"ddduuudD",
    gfem_sph_viscosity:"dduuddD",
    gfem_sph_step:"dDDDDUUUDDD",
    gfem_modes:"DDDD",
    gfem_contact_qp:"dddDD",
    gfem_friction:"dddDD",
    gfem_scatter:"uuuudD",
    gfem_pcg:"uuddDDDD",
    gfem_pcgm:"uuddudDDDDD",
    gfem_coupled:"uddD",
    gfem_sparse_factor:"uuDD",
    gfem_sparse_solve:"uudD",
    gfem_sparse_multi:"uudD",
  gfem_prepare: "duD",
  gfem_rhs: "ddudddD"
}
let active = false
const libraries = {win32: "gfem.dll", linux: "libgfem.so", darwin: "libgfem.dylib"}
const library = libraries[process.platform] || "gfem.dll"

function makeNative(libpath = path.join(__dirname, "../../native", library)) {
  const windows = process.platform === "win32"
  if (!Object.hasOwn(libraries, process.platform) || !(process.arch === "x64" || (!windows && process.arch === "arm64")))
    throw Error("The native engine requires 64-bit Node.js on Windows x64, Linux or macOS")
  if (active) throw Error("Close the active native runtime first")
  const koffi = require(process.env.KOFFI_MODULE || "koffi")
  const dll = fs.realpathSync(libpath)
  const lib = koffi.load(dll)
  const enter = lib.func("int32_t blood_thread_enter(void)")
  const leave = lib.func("void blood_thread_leave(void)")
  const trap = lib.func("int32_t blood_last_trap_code(void)")
  const functions = Object.create(null)
  for (const [name, signature] of Object.entries(signatures)) {
    const args = Array.from(signature, type =>
      (type.toLowerCase() === "u" ? "uint32_t" : "double") + " *, size_t")
    functions[name] = lib.func(`int32_t ${name}(${args.join(", ")})`)
  }
  // Windows thread-exit callbacks can outlive Koffi's module handle.
  // Keep the code mapped until process termination, even after leave().
  if (windows) {
    const pin = koffi.load("kernel32.dll").func("int GetModuleHandleExW(uint32_t, const char16_t *, void **)")
    if (!pin(1, dll, new BigUint64Array(1))) throw Error("Unable to retain the Blood DLL")
  } else {
    // RTLD_NOW | RTLD_NODELETE keeps the same guarantee on Unix.
    const pin = koffi.load(null).func("void *dlopen(const char *, int)")
    if (!pin(dll, 2 | (process.platform === "darwin" ? 0x80 : 0x1000))) throw Error("Unable to retain the Blood library")
  }
  if (enter() !== 0) throw Error("Blood thread registration failed")
  active = true
  let live = true
  function close() {
    if (!live) return
    live = false
    leave()
    active = false
  }
  function call(name, ...arrays) {
    if (!live) throw Error("Native runtime closed")
    if (!Object.hasOwn(functions, name)) throw Error("Unknown native export " + name)
    const sig = signatures[name]
    if (arrays.length !== sig.length) throw TypeError(name + " expects " + sig.length + " slices")
    const argv = []
    arrays.forEach((a, i) => {
      const Type = sig[i].toLowerCase() === "u" ? Uint32Array : Float64Array
      if (!(a instanceof Type) || !(a.buffer instanceof ArrayBuffer) ||
          a.buffer.detached || a.buffer.resizable)
        throw TypeError(name + " expects a fixed, unshared " + Type.name + " at slot " + i)
      for (let j = 0; j < i; j++) {
        const other = arrays[j]
        if (("DU".includes(sig[j]) || "DU".includes(sig[i])) && a.buffer === other.buffer &&
            a.byteLength && other.byteLength && other.byteOffset < a.byteOffset + a.byteLength &&
            a.byteOffset < other.byteOffset + other.byteLength)
          throw Error(name + " requires disjoint output storage")
      }
      argv.push(a, a.length)
    })
    // Synchronous Koffi calls preserve the registered thread and borrow the
    // typed-array storage directly. The DLL retains no pointers after return.
    const code = functions[name](...argv)
    if (code !== 1) {
      const error = trap()
      if (error) close()
      throw Error(`${name} failed (${code})` + (error ? `, Blood trap ${error}` : ""))
    }
    return code
  }
  return {call, close}
}

function run(input, output) {
  const m = JSON.parse(fs.readFileSync(input, "utf8").replace(/^\uFEFF/, ""))
  const rt = makeNative()
  try {
    const r = require("../mechanics/elements").solve(m, rt)
    const json = JSON.stringify(r, (_, v) => {
      if (typeof v === "number" && !Number.isFinite(v)) throw Error("Nonfinite result")
      return ArrayBuffer.isView(v) ? Array.from(v) : v
    })
    fs.writeFileSync(output, json + "\n", {flag: "wx"})
    if(r.modal)console.error("DOFs="+r.nd+" modes="+r.modal.modes.length+" relativeResidual="+r.residual)
    else console.error(`DOFs=${r.nd} width=${r.width} energy=${r.energy} residual=${r.residual}`)
  } finally {
    rt.close()
  }
}

module.exports = makeNative
module.exports.makeNative = makeNative
module.exports.library = library
if (require.main === module) {
  try {
    if (process.argv.length !== 4) throw Error("Usage: node src/solver/native-elements.js case.json results.json")
    run(process.argv[2], process.argv[3])
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
