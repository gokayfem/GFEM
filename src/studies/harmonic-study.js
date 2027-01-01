// In-phase sinusoidal loads, mass-normalized sparse modes and uniform modal damping.
;(()=>{
'use strict'
const inNode=typeof module!=='undefined'
function check(ok,message){if(!ok)throw Error('Harmonic response: '+message)}
// Offsets in half-power half-widths (ζ f) around each resonance.
const offsets=[-8,-4,-2,-1,-.5,-.25,0,.25,.5,1,2,4,8]
function grid(modes,start,end,steps,damping){
 const uniform=[],spacing=(end-start)/steps
 for(let i=0;i<=steps;i++){
  const frequency=i===steps?end:start+(end-start)*(i/steps)
  check(!i||frequency>uniform[i-1],'Frequency spacing is too small.')
  uniform.push(frequency)
 }
 if(!damping)return uniform
 // At most 14 extra samples per mode. Keep every uniform sample.
 const extra=[],gap=f=>Math.max(1e-10*f,1e-3*Math.min(spacing,damping*f))
 for(const {frequency:f} of modes){
  const local=offsets.map(c=>f*(1+c*damping))
  if(damping*damping<.5)local.push(f*Math.sqrt(1-2*damping*damping))
  for(const x of local){
   if(!(x>start&&x<end))continue
   const i=Math.min(steps-1,Math.floor((x-start)/spacing))
   if(Math.min(Math.abs(x-uniform[i]),Math.abs(uniform[i+1]-x))>gap(x))extra.push(x)
  }
 }
 extra.sort((a,b)=>a-b)
 const kept=[]
 for(const x of extra)if(!kept.length||x-kept.at(-1)>gap(x))kept.push(x)
 return uniform.concat(kept).sort((a,b)=>a-b)
}
function run(m,o,rt,sample){
 const lib=inNode?require('../mechanics/elements'):globalThis.ElementLibrary
 const sparse=inNode?require('./sparse-modes'):globalThis.GFEMSparseModes
 check(o&&typeof o==='object'&&!Array.isArray(o),'Expected options.')
 for(const key of Object.keys(o))check(['node','axis','start','end','steps','count','damping','hex8iMass','subspace'].includes(key),'Unknown option '+key)
 const {node,axis,start=0,end,steps=200,count=6,damping=.02,hex8iMass='nodal',subspace}=o
 check(Number.isInteger(node)&&node>=0&&node<m.nodes.length&&[0,1,2].includes(axis),'Choose a zero-based node and axis 0, 1 or 2.')
 check(Number.isFinite(start)&&start>=0&&Number.isFinite(end)&&end>start,'Require 0 <= start < end in Hz.')
 check(Number.isInteger(steps)&&steps>=1&&steps<=10000,'Use 1–10000 sweep intervals.')
 check(Number.isFinite(damping)&&damping>=0,'Expected a finite nonnegative damping ratio.')
 for(const key of ['steps','transient','contact','obstacles','gravity','modal'])check(!(key in m),'Unsupported field '+key)
 check(m.elements.every(e=>lib.types[e.type]?.dim===3),'Use 3D solid elements.')
 // Static load planning needs no point masses. Keep them in the modal solve.
 const {inertia,...loaded}=m
 const {f}=lib.preview(loaded)
 check(f.some(row=>row.some(Boolean)),'Provide a nonzero load.')
 const {modes,summary:modal,staticU}=sparse.run({...m,loads:[]},{count,hex8iMass,subspace},rt,null,f)
 // U retains the normalization of the full mode, including internal inertia.
 // Only nodal coordinates receive external forces or contribute to the probe.
 const force=modes.map(({U})=>{
  let q=0
  for(let i=0;i<U.length;i++)for(let j=0;j<3;j++)q+=U[i][j]*f[i][j]
  return q
 })
 // Omitted modes respond quasi-statically: u_res = K⁻¹F − Σ φ (φᵀF)/Ω².
 let residual=null
 if(staticU){
  residual=staticU.map(row=>row.slice(0,3))
  modes.forEach(({U,eigenvalue},j)=>{
   const q=force[j]/eigenvalue
   for(let i=0;i<U.length;i++)for(let d=0;d<3;d++)residual[i][d]-=q*U[i][d]
  })
  check(residual.every(row=>row.every(Number.isFinite)),'Nonfinite displacement.')
 }
 const correction=residual?residual[node][axis]:0
 check(correction!==0||modes.some(({U})=>U[node][axis]!==0),'Probe is restrained or absent from the retained modes.')
 check(force.some(Boolean)||residual?.some(row=>row.some(Boolean)),'No retained mode is excited by this load.')
 const amplitude=[],phase=[]
 let peak
 for(const frequency of grid(modes,start,end,steps,damping)){
  const omega=2*Math.PI*frequency
  let real=correction,imag=0
  const coefficients=modes.map((mode,j)=>{
   const a=mode.eigenvalue-omega*omega,b=2*damping*mode.omega*omega
   check(damping||Math.abs(a)>1e-12*mode.eigenvalue,'Undamped resonance. Specify positive damping.')
   const norm=Math.hypot(a,b)
   const x=(force[j]/norm)*(a/norm),y=-(force[j]/norm)*(b/norm)
   real+=mode.U[node][axis]*x
   imag+=mode.U[node][axis]*y
   return [x,y]
  })
  const amp=Math.hypot(real,imag),angle=amp?Math.atan2(imag,real):0
  check(Number.isFinite(amp),'Nonfinite response.')
  const degrees=angle*180/Math.PI
  amplitude.push([frequency,amp]);phase.push([frequency,degrees])
  // Evaluate the entire field at one instant, omega*t = -arg(probe).
  // At DC only the signed static field has physical meaning.
  function field(){
   const U=m.nodes.map(()=>[0,0,0,0,0,0])
   if(residual){
    const weight=frequency?Math.cos(angle):1
    for(let k=0;k<U.length;k++)for(let d=0;d<3;d++)U[k][d]+=weight*residual[k][d]
   }
   coefficients.forEach(([x,y],j)=>{
    const weight=frequency?x*Math.cos(angle)+y*Math.sin(angle):x
    for(let k=0;k<U.length;k++)for(let d=0;d<3;d++)U[k][d]+=weight*modes[j].U[k][d]
   })
   check(U.every(row=>row.every(Number.isFinite)),'Nonfinite displacement.')
   return {U}
  }
  sample?.(frequency,end,field)
  if(!peak||amp>peak.amplitude)peak={frequency,amplitude:amp,phase:degrees,field}
 }
 const {field,...info}=peak
 const summary={'Peak amplitude · mm':peak.amplitude,'Sampled peak · Hz':peak.frequency,'Phase at peak · °':peak.phase,
  'First mode · Hz':modes[0].frequency,'Last retained · Hz':modes.at(-1).frequency,'Modes':count,'Damping ratio':damping}
 const warnings=[]
 if(count<modal['Free coordinates']&&end>=modes.at(-1).frequency)warnings.push('Sweep reaches the last retained frequency. Increase the mode count and compare response.')
 if(hex8iMass==='dynamic')summary['Hex8I mass']=modal['Hex8I mass']
 else if(m.elements.some(e=>e.type==='Hex8I'))warnings.push('Hex8I uses nodal inertia. Check mesh convergence.')
 return {summary,curves:{'Amplitude · mm':amplitude,'Phase · °':phase},abscissa:'Frequency · Hz',
  peak:info,frequencies:modes.map(a=>a.frequency),U:field().U,...(warnings.length?{warning:warnings.join(' ')}:{})}
}
function example(){
 const model=(inNode?require('../models/modal-example'):globalThis.modalBeam)(12)
 delete model.modal
 model.name='Harmonic cantilever'
 model.notes='100 N cosine load across the tip. Probe Z at node index 48. Compare the peak with a finer frequency grid and more modes.'
 model.groups.Tip=[[48,49,51,50]]
 model.loads=[{kind:'force',group:'Tip',vector:[0,0,100]}]
 return {model,options:{node:48,axis:2,start:0,end:2000,steps:400,count:6,damping:.02}}
}
const api={run,example}
if(inNode)module.exports=api
else globalThis.GFEMHarmonic=api
})()
