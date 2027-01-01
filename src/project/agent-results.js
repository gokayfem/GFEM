// Describe cached evidence only. Numerical differences are descriptive, never certification.
;(()=>{
'use strict'
function query(result){
 if(!result?.summary)throw Error('No compatible current result.')
 const {summary,balance,warning,reason}=result
 const review=!!(summary.paused||summary.converged===false||warning||summary['Boundary envelope excursion · K']>1e-8)
 const values=Object.fromEntries(Object.entries(summary).filter(([,x])=>
  Number.isFinite(x)||typeof x==='boolean'||typeof x==='string'&&x.length<=240).slice(0,60))
 const out={summary:values,review,warning,reason,scope:'Cached study output. Check assumptions and mesh convergence.'}
 if(balance)out.balance={...balance,units:'XYZ forces N followed by XYZ moments N·mm, origin mm'}
 let peak
 result.results?.forEach?.((cell,i)=>{
  if(Number.isFinite(cell.peak)&&(!peak||cell.peak>peak.value))peak={element:i+1,value:cell.peak}
 })
 if(peak)out.peakSample={...peak,scope:'Element peak, one-based element number. Check field definition.'}
 return out
}
function compare(a,b){
 const first=query(a),second=query(b)
 const deltas={}
 for(const [k,x] of Object.entries(first.summary)){
  const y=second.summary[k]
  if(Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(y-x))deltas[k]=y-x
 }
 return {first,second,secondMinusFirst:deltas,
  scope:'Matching numeric labels only. Verify geometry, location, cases, units, settings and sampling before interpreting differences.'}
}
const api={query,compare}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMAgentResults=api
})()
