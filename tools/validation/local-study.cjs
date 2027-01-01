// python examples/lug.py --local (Gmsh 5.0.0), then node tools/validation/local-study.cjs
// Independent graded Tet10 meshes, final displacement only. The nominal
// crown target is a length field, not a measurement of every element.
// These comparisons measure mesh sensitivity, not a convergence rate.
'use strict'
const {hardPin}=require('../../src/models/contact-examples')
const {solve}=require('../../src/mechanics/elements')
const {writeFileSync}=require('node:fs')
const {join}=require('node:path')

function run(h,bulk=16){
 const mesh='lug-local-'+h+(bulk===16?'':'-bulk-'+bulk)
 const m=hardPin(require('../../examples/'+mesh+'.json'))
 m.steps.factors=[1]
 const meta={mesh,crown_target_mm:h,bulk_cap_mm:bulk,nodes:m.nodes.length,cells:m.elements.length,
  upper_bore_faces:m.groups['Upper bore'].length,base_z_mm:m.supports[0].values[2],
  tolerance_mm:m.contact.tolerance}
 const r=solve(m)
 const {contact:c,iterations}=r.steps.frames[0]
 const support=c.reaction.map((_,j)=>r.R.reduce((s,v)=>s+v[j],0))
 const imbalance=Math.hypot(...support.map((f,j)=>f+c.reaction[j]))
 if(!(c.reaction[2]>0&&imbalance<1e-7*c.reaction[2]&&c.gapError<=m.contact.tolerance))
  throw Error(mesh+' failed equilibrium or complementarity')
 // Positive quadrature area is a sampled estimate of the loaded footprint.
 const active=r.results.flatMap(e=>e.contact??[]).filter(p=>p.pressure>0)
 active.sort((a,b)=>a.pressure-b.pressure)
 let area=0
 const p95=active.find(p=>(area+=p.area)>=.95*c.activeArea)
 const force=points=>points.reduce((s,p)=>s+p.area*p.pressure,0)
 // Fixed full-width strip +/-3 mm of nominal arc from the crown. Include
 // zero pressure in the denominator and assign each sample by its angle.
 const strip=active.filter(({point:[x,y,z]})=>12*Math.abs(Math.atan2(x,z-51))<=3)
 return {...meta,status:'solved',iterations,candidates:c.candidates,active_samples:active.length,
  contact_z_N:c.reaction[2],support_z_N:support[2],imbalance_norm_N:imbalance,
  residual_N:r.residual,complementarity_error_mm:c.gapError,active_area_mm2:c.activeArea,
  peak_sample_MPa:c.maxPressure,peak_face_mean_MPa:Math.max(...c.faceMean.map(f=>f.value)),
  active_mean_MPa:force(active)/c.activeArea,active_area_p95_MPa:p95.pressure,
  crown_strip_mean_MPa:force(strip)/(6*18),peak_von_mises_MPa:Math.max(...r.results.map(e=>e.peak))}
}
const rows=[6,4,3,2.5,2].map(h=>run(h)).concat(run(2,10),run(2,8))
writeFileSync(join(__dirname,'../../examples/local-study.json'),JSON.stringify(rows,null,2)+'\n')
console.table(rows,['mesh','status','contact_z_N','peak_sample_MPa','peak_face_mean_MPa','active_mean_MPa','crown_strip_mean_MPa'])
