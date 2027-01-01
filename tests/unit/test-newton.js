"use strict";
const assert = require("node:assert/strict");
const runPlastic = require("../../src/solver/newton.js");
const runtime = require("../../src/solver/bridge.js")(require("node:fs").readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')));
const F = Float64Array;
const h = Uint32Array.from({length: 8}, (_, i) => i);
const x = F.from({length: 24}, (_, i) => (Math.floor(i / 3) >> (i % 3)) & 1);
const E = 200000, nu = 0.3, Y = 250, H = 2000;
const props = F.of(E, nu, Y, H);

function near(a, b, tol) {
  assert.ok(Math.abs(a - b) <= tol, a + " differs from " + b);
}

// Three symmetry planes. Uniform axial deformation with free lateral contraction.
function coupon(forceControl, path) {
  const fix = Uint32Array.from(x, (v, i) => +(!v || (!forceControl && i % 3 === 0)));
  const steps = path.map(value => {
    const force = new F(24), prescribed = new F(24);
    for (let i = 3; i < 24; i += 6) {
      if (forceControl) force[i] = value / 4;
      else prescribed[i] = value;
    }
    return {force, prescribed};
  });
  const states = runPlastic(runtime, x, h, props, fix, steps);
  assert.equal(states.length, path.length);
  let ep = 0, alpha = 0;
  for (const [k, state] of states.entries()) {
    // Independent scalar uniaxial solution, including reverse yielding.
    const trial = forceControl ? path[k] : E * (path[k] - ep);
    const da = Math.max(0, Math.abs(trial) - Y - H * alpha) / (forceControl ? H : E + H);
    ep += Math.sign(trial) * da;
    alpha += da;
    const sigma = forceControl ? path[k] : E * (path[k] - ep);
    const strain = sigma / E + ep;
    const lateral = -nu * sigma / E - ep / 2;
    for (let q = 0; q < 8; q++) {
      [ep, -ep/2, -ep/2, 0, 0, 0, alpha].forEach((v, i) => near(state.history[7*q+i], v, 1e-10));
      [sigma, 0, 0, 0, 0, 0].forEach((v, i) => near(state.stress[6*q+i], v, 1e-6));
    }
    for (let i = 0; i < 24; i++) {
      near(state.u[i], x[i] * (i % 3 ? lateral : strain), 1e-10);
      near(state.reaction[i], i % 3 || !fix[i] ? 0 : (2*x[i]-1)*sigma/4, 1e-6);
    }
  }
  return {states, fix, steps};
}

const permanent = (E * 0.005 - Y) / (E + H);
const pull = coupon(false, [0, 0.001, 0.005, 0.005, permanent, 0, -0.003, 0.004]);
const load = coupon(true, [100, 260, 0, -270, 0, 280]);
// Force an overshoot on the unloading correction. The rejected trial has
// reverse plastic flow, which must never contaminate the accepted history.
let unloading = false, perturbed = false, rejected = false;
const overshoot = {
  call(name, ...args) {
    runtime.call(name, ...args);
    if (name === "gfem_rhs" && unloading && !perturbed) {
      perturbed = true;
      for (let i = 0; i < 24; i++) args[6][i] *= 32;
    }
    if (name === "gfem_j2solid" && args[3][3] === permanent) {
      unloading = true;
      if (args[7][6] > permanent + 1e-6) rejected = true;
    }
  }
};
const retry = runPlastic(overshoot, x, h, props, pull.fix, pull.steps.slice(0, 5));
assert.ok(rejected);
retry[4].history.forEach((v, i) => near(v, pull.states[4].history[i], 1e-10));
assert.throws(() => runPlastic(runtime, x, h, F.of(E, nu, Y, 0), load.fix, load.steps), /J2 step 2/);
assert.throws(() => runPlastic(runtime, x, h, props, new Uint32Array(24), pull.steps), /gfem_prepare/);
console.log("J2 coupon passed: displacement control, force control, reversals, failure cases");
