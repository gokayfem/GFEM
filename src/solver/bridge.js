"use strict";

function makeGFEM(bytes) {
  const module = bytes instanceof WebAssembly.Module ? bytes : new WebAssembly.Module(bytes);
  let wasm = new WebAssembly.Instance(module).exports;
  wasm.__wasm_call_ctors();

  // d = f64 slice, u = u32 slice, s = scalar. Uppercase slices are outputs.
  const signatures = {
    gfem_build_i: "dudDDDD",
    gfem_sample_i: "udddDD",
    gfem_iso: "ddddD",
    gfem_surface: "duD",
    gfem_bushing: "dddD",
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
    gfem_build: "dudDDDD",
    gfem_prepare: "duD",
    gfem_rhs: "ddudddD",
    gfem_sample: "udddDD",
    gfem_dynamic: "ddudsD",
    gfem_joint: "dudddDDDD",
    gfem_bearing: "dudD",
    gfem_load: "dudD",
    gfem_radial: "dD",
    gfem_j2: "dD",
    gfem_j2solid: "uddddDDDD",
    gfem_thermal: "uddudddD",
    gfem_neo: "dD",
    gfem_cycle: "ddD",
    gfem_relax: "dddD",
    gfem_mobility: "duu",
    gfem_stop: "ddudsdD",
    gfem_ortho: "ddD" 
  };
  // Only these kernels initialize every output entry before reading it.
  // Uppercase alone also covers in/out slices (e.g. pivot and sparse_solve).
  const overwrite = new Set(["gfem_iso", "gfem_bushing", "gfem_prepare", "gfem_rhs","gfem_pcgm"]);
  let frames = Object.create(null);
  function createFrame(name, args) {
    if (typeof name !== "string" || !name.startsWith("gfem_") ||
        !Object.hasOwn(wasm, name) || typeof wasm[name] !== "function")
      throw new Error("Unknown GFEM export " + name);
    let sig = signatures[name];
    if (!sig) {
      // Additional exports follow the same slice/scalar ABI. Treat every slice
      // as in/out when the export has no explicit signature.
      sig = "";
      for (let i = 1; i < args.length; i++)
        sig += typeof args[i] === "number" ? "s" : "A";
    }
    const fn = wasm[name];
    const width = sig.length * 2 - sig.split("s").length + 1;
    if (fn.length !== width) throw new Error(name + " has an incompatible ABI");
    const slots = Array.from(sig, kind => ({
      expected: kind === "u" || kind === "U" ? Uint32Array :
        kind === "d" || kind === "D" ? Float64Array : null,
      output: kind === "D" || kind === "U",
      ptr: 0, size: 0, length: 0, Type: null, cached: null
    }));
    return frames[name] = {sig, argv: new Array(width), slots, overwrite: overwrite.has(name), busy: false};
  }

  function checkLive() {
    if (!wasm) throw new Error("GFEM instance discarded after a trap. Create a new instance.");
  }

  function discard(error) {
    // A trap can leave the allocator or stack inconsistent. Never call free after it.
    wasm = null;
    frames = Object.create(null);
    throw error;
  }

  function invoke(name, argv) {
    try {
      return wasm[name].apply(null, argv);
    } catch (error) {
      discard(error);
    }
  }

  function reserve(array, block) {
    const Type = block.expected || (array instanceof Float64Array ? Float64Array :
      array instanceof Uint32Array ? Uint32Array : null);
    if (!Type) throw new TypeError("Expected Float64Array or Uint32Array");
    const size = Math.max(16, array.byteLength);
    if (size > 0x7fffffff) throw new RangeError("Slice exceeds wasm32 allocation limit");
    block.Type = Type;
    block.length = array.length;
    block.size = size;
    try {
      block.ptr = wasm.blood_alloc(size, 16) >>> 0;
    } catch (error) {
      discard(error);
    }
    if (!block.ptr) throw new RangeError("GFEM allocation failed");
  }

  function release(block) {
    const ptr = block.ptr;
    block.ptr = 0;
    try {
      if (wasm) wasm.blood_free(ptr, block.size);
    } catch (error) {
      discard(error);
    }
  }

  // Reuse only the JS view, never the allocation or its contents. Growth
  // detaches old buffers and the allocator may return a different address.
  function view(block) {
    const buffer = wasm.memory.buffer, cached = block.cached;
    if (cached === undefined) return new block.Type(buffer, block.ptr, block.length);
    if (cached && cached.buffer === buffer && cached.byteOffset === block.ptr &&
        cached.length === block.length && cached.constructor === block.Type) return cached;
    return block.cached = new block.Type(buffer, block.ptr, block.length);
  }

  const handles = new WeakMap();
  function alloc(array) {
    checkLive();
    const block = {};
    reserve(array, block);
    try {
      view(block).set(array);
    } catch (error) {
      release(block);
      throw error;
    }
    function requireBlock() {
      checkLive();
      if (!handles.has(handle)) throw new Error("Disposed GFEM handle");
    }
    const handle = {
      read() {
        requireBlock();
        return view(block).slice();
      },
      write(source) {
        requireBlock();
        if (!(source instanceof block.Type) || source.length !== block.length)
          throw new TypeError("GFEM write requires the original slice type and length");
        view(block).set(source);
      },
      dispose() {
        if (handles.delete(handle)) release(block);
      }
    };
    handles.set(handle, block);
    return handle;
  }

  // Reuse the flattened argument vector for calls on persistent handles.
  function call(name) {
    checkLive();
    const frame = frames[name] || createFrame(name, arguments);
    const {sig, argv, slots} = frame;
    if (arguments.length !== sig.length + 1) throw new TypeError(name + " has wrong argument count");
    if (frame.busy) throw new Error("Reentrant GFEM call " + name);
    frame.busy = true;
    let cursor = 0, lastTemporary = -1;
    try {
      for (let i = 0; i < sig.length; i++) {
        const arg = arguments[i + 1];
        if (sig[i] === "s") {
          if (!Number.isFinite(arg)) throw new TypeError(name + " expects a finite scalar");
          argv[cursor++] = arg;
          continue;
        }
        const slot = slots[i], Type = slot.expected;
        let block = handles.get(arg);
        if (Type) {
          if (block ? block.Type !== Type : !(arg instanceof Type))
            throw new TypeError(name + " argument " + (i + 1) + " requires " + Type.name + " or a live matching handle");
        }
        if (block) {
          for (let j = 1; j <= i; j++)
            if (arguments[j] === arg && (slot.output || slots[j-1].output))
              throw new TypeError("GFEM outputs require distinct storage");
        } else {
          reserve(arg, slot);
          lastTemporary = i;
          block = slot;
          if (!slot.output || !frame.overwrite) view(block).set(arg);
        }
        argv[cursor++] = block.ptr;
        argv[cursor++] = block.length;
      }
      const code=invoke(name,argv);
      if(code!==1)throw new Error(name + " failed (" + code + ")");
      // Multilevel PCG writes only one public result. Remaining mutable
      // slots are temporary workspace and may be untouched on zero load.
      const through = name === 'gfem_pcgm' ? Math.min(6,lastTemporary) : lastTemporary;
      for (let i = 0; i <= through; i++)
        if (slots[i].ptr && (slots[i].output || sig[i] === "A"))
          arguments[i + 1].set(view(slots[i]));
      return 1;
    } finally {
      for (let i = lastTemporary; i >= 0; i--)
        if (slots[i].ptr) release(slots[i]);
      frame.busy = false;
    }
  }
  return {call, alloc};
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = makeGFEM;
  module.exports.makeGFEM = makeGFEM;
} else {
  globalThis.makeGFEM = makeGFEM;
}

