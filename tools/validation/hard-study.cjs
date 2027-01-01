// Run node tools/validation/hard-study.cjs > examples/hard-study.json from the repository root.
// examples/lug-dense.json uses examples/lug.py build(9), Gmsh 5.0.0.
// The prescribed approach is identical for every run. Positive active area
// sums quadrature weights carrying positive pressure, not an exact footprint.
'use strict'
const pin=require('../../src/models/pin-example'),{solve}=require('../../src/mechanics/elements')
const axes=[0,1,2]
function run(mesh,corrected,tolerance,penalty){
 const m=pin(require('../../examples/'+mesh+'.json'))
 if(!penalty)m.contact={method:'hard',tolerance}
 for(const o of m.obstacles){
  if(corrected)o.boreRadius=12
  else delete o.boreRadius
  if(penalty)o.penalty=penalty
  else delete o.penalty
 }
 const result=solve(m),points=result.results.flatMap(e=>e.contact??[])
 const active=points.filter(q=>q.pressure>0)
 const support=axes.map(j=>result.R.reduce((v,r)=>v+r[j],0))
 const contact=axes.map(j=>points.reduce((v,q)=>v+q.reaction[j],0))
 const imbalance=axes.map(j=>support[j]+contact[j])
 const rawRadii=points.map(({point:[x,y,z]})=>Math.hypot(x,z-51))
 const minGap=Math.min(...points.map(q=>q.gap))
 const gapError=Math.max(...points.map(q=>q.pressure>0?Math.abs(q.gap):-q.gap))
 if(!(contact[2]>0&&Math.hypot(...imbalance)<1e-7*contact[2]))throw Error(mesh+' unbalanced pin')
 if(!penalty&&!(gapError<=tolerance))throw Error(mesh+' violates complementarity')
 const pinEnergy=result.results.reduce((v,e)=>v+(e.contactEnergy??0),0)
 const {radius,origin,axis}=m.obstacles[0]
 return {
  mesh,method:penalty?'penalty':'hard',bore:corrected?'nominal':'interpolated',
  tolerance_mm:tolerance??null,penalty_N_per_mm3:penalty??null,
  nodes:m.nodes.length,cells:m.elements.length,bore_faces:m.groups['Upper bore'].length+m.groups['Lower bore'].length,
  samples:points.length,raw_radius_range_mm:[Math.min(...rawRadii),Math.max(...rawRadii)],
  bore_radius_mm:corrected?12:null,pin_radius_mm:radius,pin_origin_mm:origin,pin_axis:axis,
  E_MPa:m.materials.Steel.E,nu:m.materials.Steel.nu,base_z_mm:m.supports[0].values[2],
  contact_N:contact,support_N:support,imbalance_N:imbalance,residual_N:result.residual,
  min_gap_mm:minGap,max_penetration_mm:Math.max(0,-minGap),complementarity_error_mm:gapError,
  active_samples:active.length,active_area_mm2:active.reduce((s,q)=>s+q.area,0),
  peak_sample_MPa:Math.max(...points.map(q=>q.pressure)),
  peak_von_mises_MPa:Math.max(...result.results.map(e=>e.peak)),
  strain_energy_Nmm:result.energy-pinEnergy,penalty_energy_Nmm:pinEnergy,
  history:result.steps.frames.map(f=>({factor:f.factor,iterations:f.iterations,
   support_z_N:f.R.reduce((v,r)=>v+r[2],0),residual_N:f.residual}))
 }
}
const rows=[]
for(const penalty of [10000,20000,40000])rows.push(run('lug',false,null,penalty))
for(const mesh of ['lug','lug-fine','lug-dense']){
 rows.push(run(mesh,false,1e-8))
 for(const tol of [1e-6,1e-8,1e-9])rows.push(run(mesh,true,tol))
}
console.log(JSON.stringify(rows,null,2))
