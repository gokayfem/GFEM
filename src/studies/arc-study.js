// Spherical arc-length continuation for proportional dead loads.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const D=Float64Array
function check(ok,message){if(!ok)throw Error('Arc length: '+message)}
function example(){
 const path=node?require('./solid-path'):globalThis.GFEMSolidPath
 const {model,options:{nodes}}=path.example()
 model.name='Dead load on a guided solid arch'
 model.loads=[{nodes,kind:'nodal',vector:[0,-25,0]}]
 return {model,options:{steps:60,radius:1.3,loadScale:8}}
}
// Solve the full bordered system by scaled partial pivoting. Never factor
// the displacement block separately, as it loses rank at a simple fold.
function solve(A,b){
 const n=b.length
 for(let i=0;i<n;i++){
  const scale=Math.max(...A[i].map(Math.abs))
  if(!(scale>0&&Number.isFinite(scale)))return null
  for(let j=0;j<n;j++)A[i][j]/=scale
  b[i]/=scale
 }
 for(let i=0;i<n;i++){
  let p=i
  for(let j=i+1;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[p][i]))p=j
  if(!(Math.abs(A[p][i])>1e-13))return null
  ;[A[p],A[i]]=[A[i],A[p]]
  ;[b[p],b[i]]=[b[i],b[p]]
  const row=A[i]
  for(let j=i+1;j<n;j++){
   const a=A[j],q=a[i]/row[i]
   if(!q)continue
   for(let k=i+1;k<n;k++)a[k]-=q*row[k]
   b[j]-=q*b[i]
  }
 }
 for(let i=n-1;i>=0;i--){
  for(let j=i+1;j<n;j++)b[i]-=A[i][j]*b[j]
  b[i]/=A[i][i]
 }
 return b.every(Number.isFinite)?b:null
}
function run(m,o,rt,sample){
 const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
 check(m?.nodes?.length<=128&&m?.elements?.length<=256,'Use at most 128 nodes and 256 elements.')
 check(m.elements.every(e=>['Tet4','Hex8'].includes(e?.type)),'Use Tet4 or Hex8 solids.')
 check(!('mode' in m)||m.mode==='solid','Use solid mode.')
 for(const key of ['steps','modal','transient','gravity','inertia','equations','contact','obstacles'])
  check(!(key in m),'Unsupported field '+key)
 check(!m.solver||m.solver==='auto','Select auto for the dense bordered solver.')
 check((m.supports??[]).every(s=>!s.basis&&s.values?.every(x=>x===null||x===0)),'Use homogeneous Cartesian supports.')
 for(const key of Object.keys(o??{}))check(['steps','radius','loadScale'].includes(key),'Unknown option '+key)
 const {steps,radius,loadScale}=o??{}
 check(Number.isInteger(steps)&&steps>=1&&steps<=500,'Use 1–500 increments.')
 check([radius,loadScale].every(x=>Number.isFinite(x)&&x>0),'Radius and load scale must be positive.')
 const {n,cells,f,fixed,expand}=lib.prepare({...m,steps:{factors:[0,1]}},rt)
 check(cells.every(c=>c.pr.hyperelastic===true),'All cells require neo-Hookean elasticity (hyperelastic: true).')
 const free=Array.from(f.keys()).filter(i=>!fixed[i]),d=free.length
 const id=new Int32Array(n).fill(-1)
 free.forEach((i,j)=>id[i]=j)
 const P=D.from(free,i=>f[i]),norm=Math.hypot(...P)
 check(norm>0&&Number.isFinite(norm),'Supply a nonzero dead load on free components.')
 const unpack=x=>D.from(id,i=>i<0?0:x[i])
 // x = (free displacements, loadScale * load factor), all in mm.
 function assemble(x){
  const A=Array.from({length:d},()=>new D(d+1))
  const lambda=x[d]/loadScale,b=new D(d+1)
  P.forEach((v,i)=>{b[i]=lambda*v;A[i][d]=-v/loadScale})
  const u=unpack(x)
  let energy=0
  for(const {local,h} of cells){
   const {k,force,output}=local.response(D.from(h,i=>u[i]))
   energy+=output.energy
   for(let i=0;i<h.length;i++){
    const a=id[h[i]]
    if(a<0)continue
    b[a]-=force[i]
    for(let j=0;j<h.length;j++){
     const c=id[h[j]]
     if(c>=0)A[a][c]+=k[i*h.length+j]
    }
   }
  }
  return {A,b,lambda,energy,residual:Math.hypot(...b)}
 }
 function direction({A},previous){
  const b=new D(d+1)
  b[d]=1
  const t=solve([...A,previous.slice()],b)
  check(t,'Singular bordered tangent. Check restraints or reduce the increment.')
  const length=Math.hypot(...t)
  check(length>0&&Number.isFinite(length),'Invalid tangent norm.')
  return t.map(v=>v/length)
 }
 function advance(x,t,r){
  let y=x.map((v,i)=>v+r*t[i])
  for(let it=0;it<=12;it++){
   const delta=y.map((v,i)=>v-x[i]),length=Math.hypot(...delta)
   // Stay on the forward side of the sphere and reject large branch jumps.
   if(!(length>0&&delta.reduce((s,v,i)=>s+v*t[i],0)>.5*length))return null
   let state
   try{state=assemble(y)}
   catch(e){
    if(/gfem_neo failed|Nonfinite solid response/.test(e.message))return null
    throw e
   }
   const {A,b,lambda,residual}=state,error=Math.abs(length-r)
   // Near a zero crossing the preceding load supplies a force scale.
   // A fixed 1 N floor alone can accept a predictor with no correction
   // when the stiffness and dead load are both small.
   const scale=Math.max(Math.min(1,Math.abs(x[d]/loadScale)*norm),Math.abs(lambda)*norm)
   if(!Number.isFinite(scale))return null
   if(error<=1e-10*r&&residual<=1e-9*scale)
    return {y,state,error,it}
   b[d]=r-length
   const update=solve([...A,delta.map(v=>v/length)],b)
   if(!update)return null
   y=y.map((v,i)=>v+update[i])
  }
  return null
 }
 let x=new D(d+1),state=assemble(x),t=new D(d+1)
 t[d]=1
 const factors=[],motion=[],slopes=[],energies=[],residuals=[],arcs=[]
 let U,cuts=0,maxError=0,iterations=0,folds=0,sign=1,s=0
 for(let j=0;j<=steps;j++){
  if(j){
   let a,r=radius
   for(let cut=0;cut<=8;cut++){
    a=advance(x,t,r)
    if(a)break
    r/=2;cuts++
   }
   check(a,'Correction failed at increment '+j+'. Reduce radius or check the model.')
   x=a.y;state=a.state;s+=r
   maxError=Math.max(maxError,a.error)
   iterations+=a.it
  }
  const next=direction(state,t)
  if(next[d]*sign<0){folds++;sign=-sign}
  t=next
  const u=P.reduce((sum,v,i)=>sum+v*x[i],0)/norm
  check([u,s,state.energy,state.lambda,state.residual].every(Number.isFinite),'Nonfinite result.')
  factors.push([j,state.lambda]);motion.push([j,u]);slopes.push([j,t[d]/loadScale])
  energies.push([j,state.energy]);residuals.push([j,state.residual]);arcs.push([j,s])
  U=expand(unpack(x))
  const frame=U
  sample?.(j,steps,()=>({U:frame}))
 }
 const peak=factors.reduce((a,b)=>a[1]>b[1]?a:b)
 return {summary:{'Peak sampled factor':peak[1],'Increment at peak':peak[0],'Load reversals':folds,
  'Max free residual · N':Math.max(...residuals.map(p=>p[1])),'Max radius error · mm':maxError,
  'Newton corrections':iterations,'Cutbacks':cuts},
  curveAxes:{'Equilibrium path':'Load projection · mm'},
  curves:{'Equilibrium path':factors.map(([j,v])=>[motion[j][1],v]),'Load factor':factors,
   'Load projection · mm':motion,'Factor derivative · 1/mm':slopes,'Strain energy · N·mm':energies,
   'Free residual · N':residuals,'Accumulated arc · mm':arcs},abscissa:'Increment',U}
}
const api={example,run}
if(node)module.exports=api
else globalThis.GFEMArc=api
})()
