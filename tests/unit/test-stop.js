"use strict";
const assert = require("node:assert/strict");
const runtime = require("../../src/solver/bridge")(require("node:fs").readFileSync(require.resolve("../../native/gfem.wasm")));
const runTwist = require("../../src/models/twist");
const solve = gap_m => runTwist(runtime,300,8,70e9,{gap_m,stiffness_N_m:20e6});

const free = runTwist(runtime);
const open = solve(.001);
assert.equal(open.log.first_active_step,null);
assert.equal(open.log.peak_stop_reaction_N,0);
assert.deepEqual(open.trace,free.trace.map(row=>[...row,0,0]));
assert.equal(open.log.energy_defect,free.log.energy_defect);
assert.throws(()=>solve(-1),RangeError);

const gap = 30e-6;
const {trace,log} = solve(gap);
// Switching and peak both occur between stored playback frames.
assert.equal(log.first_active_step,41);
assert.equal(trace.findIndex(row=>row[10]>0),11);
assert.ok(log.peak_stop_reaction_N > Math.max(...trace.map(row=>row[10])));
assert.ok(Math.abs(log.peak_stop_reaction_N-271.32437892)<1e-5);
assert.ok(log.peak_abs_tip_z_um < free.log.peak_abs_tip_z_um);
assert.ok(log.max_free_residual_N < 1e-5);
assert.ok(log.energy_defect > 0 && log.energy_defect < .001);
assert.ok(trace.slice(12).some(row=>row[3]<0 && row[10]===0));
for (const row of trace) {
  const d = Math.max(0,row[3]-gap);
  assert.equal(row[10],20e6*d);
  assert.ok(Math.abs(row[11]-10e6*d*d)<1e-14);
  assert.ok(Math.abs(row[7]+row[8]+row[11]-row[9])<1e-5);
}
console.log("T01 open and active stop passed",log);
