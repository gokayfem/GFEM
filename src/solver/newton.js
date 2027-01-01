"use strict";

// Quasistatic small-strain J2 loading. Each step specifies TOTAL nodal force
// and TOTAL displacement on fixed DOFs. All histories start at zero.
// Each element has 8 blocks of [ep_xx, yy, zz, xy, yz, xz, alpha] with
// engineering plastic shear strains. Stress has 6 tensor entries per point.
function runPlastic(runtime, x, h, props, fix, steps) {
  const n = x.length, ne = h.length / 8;
  const F = Float64Array;
  if (!(x instanceof F) || !n || n % 3 || !(h instanceof Uint32Array) ||
      !Number.isInteger(ne) || !ne || h.some(i => i >= n / 3) ||
      !(props instanceof F) || props.length !== 4 * ne ||
      !(fix instanceof Uint32Array) || fix.length !== n || !Array.isArray(steps))
    throw new TypeError("Invalid J2 mesh, material, constraints or steps");

  let width = 0;
  const elastic = new F(props.length);
  for (let e = 0; e < ne; e++) {
    const nodes = h.subarray(8 * e, 8 * e + 8);
    width = Math.max(width, 3 * (1 + Math.max(...nodes) - Math.min(...nodes)));
    elastic[4 * e] = props[4 * e];
    elastic[4 * e + 1] = props[4 * e + 1];
  }
  const blocks = [];
  function keep(a) {
    if (!runtime.alloc) return a;
    const block = runtime.alloc(a);
    blocks.push(block);
    return block;
  }

  const states = [];
  try {
    const tangent = keep(new F(n * width)), factor = keep(new F(n * width));
    const g = keep(new F(200 * ne)), cells = keep(h), material = keep(props);
    const zero = new F(n), residual = new F(n), du = new F(n);
    const internal = new F(n), trial = new F(n);
    runtime.call("gfem_build", x, cells, elastic, tangent, new F(0), new F(n), g);
    // Reject mechanisms even when the initial force residual vanishes.
    runtime.call("gfem_prepare", tangent, fix, factor);
    let old = new F(56 * ne), previous = new F(n), peak = 0;

    for (const step of steps) {
      const {force, prescribed} = step;
      for (const a of [force, prescribed]) {
        if (!(a instanceof F) || a.length !== n || !a.every(Number.isFinite))
          throw new TypeError("Expected finite force and prescribed displacement vectors");
      }
      const history = new F(old.length), stress = new F(48 * ne);
      const u = previous.slice();
      for (let i = 0; i < n; i++) if (fix[i]) u[i] = prescribed[i];

      // Every trial is integrated from the last converged state, including
      // rejected points in the line search. Only free DOFs enter the norm.
      function evaluate(v) {
        runtime.call("gfem_j2solid", cells, g, material, v, old, tangent, internal, history, stress);
        let norm = 0;
        for (let i = 0; i < n; i++) {
          residual[i] = fix[i] ? 0 : force[i] - internal[i];
          norm = Math.hypot(norm, residual[i]);
        }
        if (!Number.isFinite(norm)) throw new Error("Nonfinite residual");
        return norm;
      }

      let norm = evaluate(u), iterations = 0;
      let scale = norm;
      for (let i = 0; i < n; i++) scale = Math.max(scale, Math.abs(internal[i]));
      const tolerance = 1e-10 * scale + 1e-12 * peak;
      while (norm > tolerance) {
        if (++iterations > 40) throw new Error("Newton iteration limit exceeded");
        runtime.call("gfem_prepare", tangent, fix, factor);
        runtime.call("gfem_rhs", tangent, factor, fix, zero, residual, zero, du);
        for (let t = 1; ; t *= 0.5) {
          for (let i = 0; i < n; i++) trial[i] = u[i] + t * du[i];
          const next = evaluate(trial);
          if (next <= tolerance || next <= (1 - 1e-4 * t) * norm) {
            u.set(trial);
            norm = next;
            break;
          }
          if (t <= 2 ** -20) throw new Error("Newton line search failed");
        }
      }
      const reaction = internal.map((value, i) => value - force[i]);
      for (const value of internal) peak = Math.max(peak, Math.abs(value));
      states.push({u, reaction, history, stress, iterations});
      old = history;
      previous = u;
    }
    return states;
  } catch (error) {
    throw new Error("J2 step " + (states.length + 1) + ": " + error.message, {cause: error});
  } finally {
    for (const block of blocks) block.dispose();
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = runPlastic;
  module.exports.runPlastic = runPlastic;
} else {
  globalThis.runPlastic = runPlastic;
}
