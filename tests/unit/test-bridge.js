'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const bytes = fs.readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm'))
const rt = require('../../src/solver/bridge')(bytes)
const d = (...a) => Float64Array.of(...a)
const u = (...a) => Uint32Array.of(...a)
const prepare = (...args) => rt.call('gfem_prepare', ...args)

// Repeated shapes must see new data, including when the JS slices overlap.
const k = d(4, 9), out = d(NaN, NaN), fix = u(0, 0)
assert.equal(prepare(k, fix, out), 1)
assert.deepEqual(out, d(2, 3))
k.set([16, 25])
assert.equal(prepare(k, fix, k), 1)
assert.deepEqual(k, d(4, 5))
const overlap = d(9, 16, 0)
prepare(overlap.subarray(0, 2), fix, overlap.subarray(1))
assert.deepEqual(overlap, d(9, 3, 4))
assert.throws(() => prepare(d(4, -1), fix, out), /failed/)
assert.deepEqual(out, d(2, 3))
assert.throws(() => prepare(k, out, out), /Uint32Array/)
assert.throws(() => prepare(k, fix), /wrong argument count/)

// Changing allocation sizes, memory growth and mixed handles invalidate views.
const h = rt.alloc(d(25, 36))
const large = rt.alloc(new Float64Array(1 << 20))
prepare(h, fix, out)
assert.deepEqual(out, d(5, 6))
assert.throws(() => prepare(h, fix, h), /distinct storage/)
prepare(d(49, 64), fix, h)
assert.deepEqual(h.read(), d(7, 8))
large.dispose()
h.dispose()
h.dispose()
assert.throws(() => h.read(), /Disposed/)
assert.throws(() => prepare(h, fix, out), /live matching handle/)
const small = d(0)
prepare(d(81), u(0), small)
assert.deepEqual(small, d(9))

// Both pivot arguments are in/out. When they alias, the last copy wins.
const a = d(2), b = d(8)
rt.call('gfem_pivot', a, b)
assert.deepEqual(b, d(4))
a[0] = 3
b[0] = 15
rt.call('gfem_pivot', a, b)
assert.deepEqual(b, d(5))
rt.call('gfem_pivot', b, b)
assert.deepEqual(b, d(1))

// Inject a trap at each Wasm boundary without corrupting a real allocator.
for (const fault of ['blood_alloc', 'gfem_prepare', 'blood_free']) {
  let trapped = false, afterTrap = 0
  class Instance {
    constructor(mod) {
      this.exports = {...new WebAssembly.Instance(mod).exports}
      for (const name of ['blood_alloc', 'gfem_prepare', 'blood_free']) {
        const fn = this.exports[name]
        this.exports[name] = (...args) => {
          if (trapped) afterTrap++
          if (name === fault) {
            trapped = true
            throw new WebAssembly.RuntimeError('test trap')
          }
          return fn(...args)
        }
        Object.defineProperty(this.exports[name], "length", {value: fn.length})
      }
    }
  }
  const ctx = {WebAssembly: {Module: WebAssembly.Module, Instance}, Float64Array, Uint32Array}
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../../src/solver/bridge.js'), 'utf8'), ctx)
  const broken = ctx.makeGFEM(bytes)
  assert.throws(() => broken.call('gfem_prepare', k, fix, out), /test trap/)
  assert.throws(() => broken.alloc(k), /discarded/)
  assert.throws(() => broken.call('gfem_prepare', k, fix, out), /discarded/)
  assert.equal(afterTrap, 0)
}
console.log('Bridge passed copies, aliases, handles, growth, failures and traps.')

