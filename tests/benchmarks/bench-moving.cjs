'use strict'
// Run with node tests/benchmarks/bench-moving.cjs. No rebuild needed with a matching gfem.wasm.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const fluid=require('../../src/studies/moving-fluid')
const rt=require('../../src/solver/bridge')(fs.readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const rows=[]
function average(curve){
 const sum=curve.reduce((s,[,v],i)=>s+(i===0||i===curve.length-1?v/2:v),0)
 return sum/(curve.length-1)
}
function sample(N,factor){
 const {model,options}=fluid.example(N)
 const steps=options.steps*factor,dt=options.dt/factor
 assert.equal(steps*dt,216e-6)
 assert.deepEqual([...new Set(model.nodes.map(p=>p[2]))],[0,2,4,5])
 const {summary:s,curves,warning}=fluid.run(model,{...options,steps,dt},rt)
 assert.equal(warning,undefined)
 assert.equal(s['Interface nodes'],(N+1)**2)
 const p=curves['Mean pressure · MPa'],u=curves['Interface motion · mm']
 const energy=curves['Solid energy · N·mm']
 for(const c of [p,u,energy])assert.equal(c.length,steps+1)
 const row={N,cells:model.elements.length,steps,dtSeconds:dt,limitSeconds:s['Reference dt limit · s'],
  peakAbsCellMPa:s.peakPressure,meanPressureMPa:average(p),finalMeanPressureMPa:p.at(-1)[1],
  peakMotionMm:s['Peak interface motion · mm'],meanMotionMm:average(u),
  peakSolidNmm:Math.max(...energy.map(r=>r[1])),meanSolidNmm:average(energy),
  maxEnergyError:s.maxEnergyError,maxWorkDefect:s['Relative work defect'],minJ:s.minJ}
 assert(Object.values(row).every(Number.isFinite))
 return row
}
const metrics=['peakAbsCellMPa','meanPressureMPa','peakMotionMm','meanMotionMm','peakSolidNmm','meanSolidNmm']
function change(a,b){
 return {from:[a.N,a.steps],to:[b.N,b.steps],
  percent:Object.fromEntries(metrics.map(k=>[k,100*(b[k]/a[k]-1)])),
  energyDriftReduction:a.maxEnergyError/b.maxEnergyError}
}
const time=[],space=[]
for(const N of [4,6,8,12]){
 const a=sample(N,1),b=sample(N,2)
 const delta=change(a,b)
 assert(Math.abs(delta.energyDriftReduction-4)<.01)
 assert(Object.values(delta.percent).every(v=>Math.abs(v)<.01))
 time.push(delta)
 if(rows.length)space.push(change(rows.at(-1),b))
 rows.push(a,b)
}
const report={durationSeconds:216e-6,zPlanesMm:[0,2,4,5],rows,time,space}
fs.writeFileSync(require('node:path').join(__dirname,'../../docs/audit/moving-12.json'),JSON.stringify(report,null,2)+'\n')
console.table(rows)
console.log(time,space)
