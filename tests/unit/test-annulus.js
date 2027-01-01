"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const gfem = require("../../src/solver/bridge.js")(fs.readFileSync(process.argv[2] || path.join(__dirname, "../../native/gfem.wasm")));

function solve(n, order, nu) {
  const u = new Float64Array(n * order + 1).fill(NaN);
  gfem.call("gfem_radial", Float64Array.of(nu, order), u);
  assert(u.every(Number.isFinite));
  return u;
}

// Reconstruct a polynomial about each element center. Check weak equilibrium
// by integrating stresses against test functions, without building K.
function check(n, order, nu) {
  const u = solve(n, order, nu);
  const residual = new Float64Array(u.length);
  residual[0] = -1;
  const twiceMu = 1 / (1 + nu), lambda = twiceMu * nu / (1 - 2 * nu);
  const a = (1 + nu) * (1 - 2 * nu) / 3, b = 4 * (1 + nu) / 3;
  let err = 0, norm = 0, peak = 0;
  const samples = 8192 / n;
  for (let e = 0; e < n; e++) {
    const i = e * order;
    const left = u[i], right = u[i + order];
    const mid = order === 2 ? u[i+1] : (left+right)/2;
    const linear = (right-left)/2, quadratic = (left+right)/2-mid;
    function field(z) {
      const r = 1 + (e + (1+z)/2)/n;
      const v = mid + z*(linear + z*quadratic);
      const dr = 2*n*(linear + 2*z*quadratic);
      const pressureTerm = lambda*(dr + v/r);
      return [r, v, pressureTerm+twiceMu*dr, pressureTerm+twiceMu*v/r, pressureTerm];
    }
    for (let j = 0; j < samples; j++) {
      const [r,v,sr,st,sz] = field((2*j+1)/samples-1);
      const exact = a*r + b/r;
      norm += r*exact**2;
      err += r*(v-exact)**2;
      peak = Math.max(peak, Math.abs(sr-(1-4/r**2)/3),
        Math.abs(st-(1+4/r**2)/3), Math.abs(sz-2*nu/3));
    }
    for (const sign of [-1,1]) for (const side of [-1,1]) {
      const z = sign*Math.sqrt((3 + side*2*Math.sqrt(6/5))/7);
      const weight = (18-side*Math.sqrt(30))/(72*n);
      const [r,,sr,st] = field(z);
      const shape = order === 1 ? [(1-z)/2,(1+z)/2] : [z*(z-1)/2,1-z*z,z*(z+1)/2];
      const grad = order === 1 ? [-n,n] : [n*(2*z-1),-4*n*z,n*(2*z+1)];
      for (let j=0; j<=order; j++) residual[i+j] += weight*(r*sr*grad[j]+st*shape[j]);
    }
  }
  assert(Math.hypot(...residual) < 1e-10, "weak equilibrium");
  return {l2:Math.sqrt(err/norm), peak};
}

// Reference slopes from the independent NumPy dense solver at nu = 0.3.
const slopes = [
  [1.94969534,1.98690465,1.99670182,1.99922045],
  [2.97020552,2.99213911,2.99800411,2.99949869]
];
for (const order of [1,2]) {
  const seq = [4,8,16,32,64].map(n => check(n,order,0.3));
  const rates = seq.slice(1).map(({l2},i) => Math.log2(seq[i].l2/l2));
  rates.forEach((rate,i) => assert(Math.abs(rate-slopes[order-1][i]) < 1e-5));
  for (let i=1; i<seq.length; i++) assert(seq[i].peak < seq[i-1].peak);
  assert(seq[4].peak < (order===1 ? 0.04 : 0.0004));
  console.log("Annulus P"+order, "L2 rates", rates, "64 elements", seq[4]);
  for (const nu of [-0.25,0,0.4]) assert(check(32,order,nu).l2 < 0.001);
}
for (const params of [[NaN,1],[-1,1],[0.5,1],[0.3,1.5],[0.3,2],[0.3]]) {
  assert.throws(() => gfem.call("gfem_radial", Float64Array.from(params), new Float64Array(4)), /gfem_radial failed/);
}
