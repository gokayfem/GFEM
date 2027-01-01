// Repeat independently of the regression suite. The output measures numerical
// sensitivity of one fixture. It does not estimate physical accuracy.
const pin=require('../../src/models/pin-example'),{solve}=require('../../src/mechanics/elements')
const checks=[]
for(const size of ['lug','lug-fine']) for(const penalty of [10000,20000,40000]){
 const m=pin(require('../../examples/'+size+'.json'))
 m.obstacles.forEach(o=>o.penalty=penalty)
 const s=solve(m),p=s.results.flatMap(r=>r.contact??[])
 const support=s.R.reduce((v,r)=>v+r[2],0)
 const contact=p.reduce((v,q)=>v+q.reaction[2],0)
 if(Math.abs(support+contact)>1e-7*Math.abs(contact))throw Error('Unbalanced pin')
 checks.push({cells:m.elements.length,penalty_N_per_mm3:penalty,force_z_N:contact,
  min_gap_mm:Math.min(...p.map(q=>q.gap)),peak_sample_MPa:Math.max(...p.map(q=>q.pressure)),
  active_area_mm2:p.reduce((s,q)=>q.gap<0?s+q.area:s,0),imbalance_N:contact+support})
}
console.log(JSON.stringify(checks,null,2))
