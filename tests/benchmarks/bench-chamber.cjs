'use strict'
// Run with node tests/benchmarks/bench-chamber.cjs. No rebuild needed with a matching gfem.wasm.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const fluid=require('../../src/studies/moving-fluid')
const rt=require('../../src/solver/bridge')(fs.readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
assert.deepEqual(fluid.example(),fluid.example(4,1))
for(const args of [[1,1],[2.5,1],[4,0],[4,-1],[4,1.5],[4,NaN],[4,'2']])
 assert.throws(()=>fluid.example(...args),/integer/)
assert.throws(()=>fluid.example(16,4),/10,000/)
const tooThin=fluid.example(4,6)
assert.throws(()=>fluid.prepare(tooThin.model,tooThin.options),/acoustic/)
function average(curve){
 const sum=curve.reduce((s,[,v],i)=>s+(i===0||i===curve.length-1?v/2:v),0)
 return sum/(curve.length-1)
}
function sample(layers){
 const N=4*layers
 const {model,options}=fluid.example(N,layers)
 const {steps,dt}=options
 assert.equal(steps,360)
 assert.equal(steps*dt,216e-6)
 assert.equal(model.elements.length,18*N*N*layers)
 assert.equal(model.nodes.length,(N+1)**2*(3*layers+1))
 const zPlanesMm=[...new Set(model.nodes.map(p=>p[2]))]
 assert.equal(zPlanesMm.length,3*layers+1)
 assert.equal(zPlanesMm[0],0)
 assert.equal(zPlanesMm[2*layers],4)
 assert.equal(zPlanesMm.at(-1),5)
 const mesh=fluid.prepare(model,options)
 assert(Math.abs(mesh.volFluid-256)<1e-9)
 let lidVolume=0
 for(const [i,e] of model.elements.entries()){
  const lid=e.material==='Lid'
  assert(e.nodes.every(j=>lid?model.nodes[j][2]>=4:model.nodes[j][2]<=4))
  if(lid)lidVolume+=mesh.g[16*i+12]
 }
 assert(Math.abs(lidVolume-64)<1e-9)
 assert([...mesh.ties].every(i=>model.nodes[i][2]===4))
 const {summary:s,curves,warning}=fluid.run(model,options,rt)
 assert.equal(warning,undefined)
 assert.equal(s['Interface nodes'],(N+1)**2)
 const p=curves['Mean pressure · MPa'],u=curves['Interface motion · mm']
 const energy=curves['Solid energy · N·mm']
 for(const c of [p,u,energy])assert.equal(c.length,steps+1)
 const row={N,layers,cells:model.elements.length,steps,dtSeconds:dt,limitSeconds:s['Reference dt limit · s'],
  peakAbsCellMPa:s.peakPressure,meanPressureMPa:average(p),finalMeanPressureMPa:p.at(-1)[1],
  peakMotionMm:s['Peak interface motion · mm'],meanMotionMm:average(u),
  peakSolidNmm:Math.max(...energy.map(r=>r[1])),meanSolidNmm:average(energy),
  maxEnergyError:s.maxEnergyError,maxWorkDefect:s['Relative work defect'],minJ:s.minJ}
 assert(Object.values(row).every(Number.isFinite))
 assert(row.minJ>0&&row.maxEnergyError<.001&&row.maxWorkDefect<.001)
 return {...row,zPlanesMm}
}
const metrics=['peakAbsCellMPa','meanPressureMPa','peakMotionMm','meanMotionMm','peakSolidNmm','meanSolidNmm']
function change(a,b){
 return {from:[a.N,a.layers],to:[b.N,b.layers],
  percent:Object.fromEntries(metrics.map(k=>[k,100*(b[k]/a[k]-1)]))}
}
const rows=[1,2,3].map(sample)
const space=rows.slice(1).map((row,i)=>change(rows[i],row))
const report={durationSeconds:216e-6,rows,space}
fs.writeFileSync(require('node:path').join(__dirname,'../../docs/audit/chamber-12.json'),JSON.stringify(report,null,2)+'\n')
console.table(rows)
console.log(space)
