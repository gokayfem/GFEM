'use strict'
const assert=require('node:assert/strict')
const {fluidCSV,fluidVTU}=require('../../src/fluids/sph-export')
const scene=require('../../src/fluids/sph-scenes')('collision',8)
for(const scheme of ['WCSPH','PBF']){
 const run=require('../../src/fluids/sph')({...scene,scheme})
 let s
 try{run.step();s=run.snapshot()}finally{run.close()}
 const rows=fluidCSV(s).trim().split('\n'),xml=fluidVTU(s)
 const header=rows.shift()
 assert.equal(header.includes('pressure_Pa'),scheme==='WCSPH')
 assert.equal(xml.includes('pressure_Pa'),scheme==='WCSPH')
 assert.equal(rows.length,scene.fluid)
 assert(xml.includes(`NumberOfPoints="${s.fluid}" NumberOfCells="${s.fluid}"`))
 function values(name){
  return xml.split('Name="'+name+'"')[1].split('>')[1].split('<')[0].split(' ').map(Number)
 }
 assert.deepEqual(values('TimeValue'),[s.time])
 assert.deepEqual(values('positions_m'),Array.from(s.x))
 assert.deepEqual(values('velocity_m_s'),Array.from(s.v))
 assert.deepEqual(values('density_kg_m3'),Array.from(s.rho))
 if(s.pressure)assert.deepEqual(values('pressure_Pa'),Array.from(s.pressure))
 const ids=rows.map((_,i)=>i)
 assert.deepEqual(values('connectivity'),ids)
 assert.deepEqual(values('offsets'),ids.map(i=>i+1))
 assert.deepEqual(values('types'),ids.map(()=>1))
 for(const i of ids){
  const pos=3*i,expected=[i,s.time,...s.x.slice(pos,pos+3),...s.v.slice(pos,pos+3),s.rho[i]]
  if(s.pressure)expected.push(s.pressure[i])
  assert.deepEqual(rows[i].split(',').map(Number),expected)
 }
 assert.throws(()=>fluidCSV({...s,rho:[]}),/snapshot/)
 assert.throws(()=>fluidVTU({...s,time:NaN}),/snapshot/)
}
console.log('SPH CSV and VTU checks passed')
