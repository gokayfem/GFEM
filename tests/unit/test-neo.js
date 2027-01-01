"use strict";
const assert = require("node:assert/strict");
const file = process.argv[2] || require("node:path").join(__dirname, "../../native/gfem.wasm");
const gfem = require("../../src/solver/bridge.js")(require("node:fs").readFileSync(file));
function evaluate(p) {
  const y = new Float64Array(91);
  gfem.call("gfem_neo", Float64Array.from(p), y);
  return y;
}
const rigid = evaluate([100,.25, .6,-.8,0, .8,.6,0, 0,0,1]);
assert(rigid.slice(0,10).every(x => Math.abs(x)<1e-13));
const p = [100,.25, 1.2,.33,-.1, .01,.93,.1, -.15,.12,1.1];
const y = evaluate(p), h = 1e-5;
let error = 0;
for (let b=0; b<9; b++) {
  const plus=p.slice(), minus=p.slice();
  plus[2+b]+=h;
  minus[2+b]-=h;
  const r=evaluate(plus), l=evaluate(minus);
  assert(Math.abs((r[0]-l[0])/(2*h)-y[1+b])<1e-7);
  for (let a=0; a<9; a++) {
    error=Math.max(error, Math.abs((r[1+a]-l[1+a])/(2*h)-y[10+9*a+b]));
    assert(Math.abs(y[10+9*a+b]-y[10+9*b+a])<1e-12);
  }
}
assert(error<1e-7);
for (const x of [0,-1,NaN,Infinity,1e200,1e-200])
  assert.throws(()=>evaluate([100,.25,x,0,0,0,1,0,0,0,1]), /gfem_neo failed/);
console.log("Neo-Hookean checks passed. Maximum absolute tangent error", error);
