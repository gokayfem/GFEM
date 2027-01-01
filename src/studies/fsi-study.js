// Plane-wave fluid column, reciprocal pressure coupling, mm/N/tonne/s.
;(()=>{
'use strict'
const vector=n=>new Float64Array(n)
const matrix=n=>Array.from({length:n},()=>vector(n))
const finite=Number.isFinite
function check(ok,message){if(!ok)throw Error('Acoustic FSI · '+message)}
function example(){
 const nodes=[[0,0,0],[20,0,0],[20,20,0],[0,20,0],[0,0,20],[20,0,20],[20,20,20],[0,20,20]]
 const model={name:'Water column and elastic piston',type:'Hex8',mode:'solid',
  notes:'An initially pressurized acoustic column drives the Wetted face. The piston compresses against the fixed Base.',
  nodes,elements:[{type:'Hex8',nodes:[0,1,2,3,4,5,6,7]}],props:{E:800,nu:0,rho:7.8e-9},
  groups:{Wetted:[[0,4,7,3]],Base:[[1,2,6,5]]},
  supports:[{group:'Base',values:[0,0,0]},{group:'Wetted',values:[null,0,0]}],loads:[]}
 return {model,options:{group:'Wetted',length:300,cells:60,rho:1e-9,soundSpeed:1480000,pressure:.1,dt:1e-6,steps:1000}}
}
function dot(a,b){
 let s=0
 for(let i=0;i<a.length;i++)s+=a[i]*b[i]
 return s
}
// Fluid unknowns first. Only the last fluid row touches the dense structure block.
function product(A,x,r){
 const y=vector(x.length)
 for(let i=0;i<x.length;i++)for(let j=i<r?Math.max(0,i-1):r-1;j<=i;j++){
  y[i]+=A[i][j]*x[j]
  if(j!==i)y[j]+=A[i][j]*x[i]
 }
 return y
}
function factor(A,r){
 const L=matrix(A.length)
 const start=i=>i<r?Math.max(0,i-1):r-1
 for(let i=0;i<A.length;i++)for(let j=start(i);j<=i;j++){
  let a=A[i][j]
  for(let k=start(i);k<j;k++)a-=L[i][k]*L[j][k]
  if(i===j){
   check(finite(a)&&a>1e-13*A[i][i],'Singular or ill-conditioned mass or stiffness. Check supports and density.')
   L[i][j]=Math.sqrt(a)
  }else L[i][j]=a/L[j][j]
 }
 return b=>{
  const x=b.slice()
  for(let i=0;i<x.length;i++){
   for(let j=start(i);j<i;j++)x[i]-=L[i][j]*x[j]
   x[i]/=L[i][i]
  }
  for(let i=x.length-1;i>=0;i--){
   x[i]/=L[i][i]
   for(let j=start(i);j<i;j++)x[j]-=L[i][j]*x[i]
  }
  return x
 }
}
function structure(model,group,dt,rt){
 const lib=typeof module!=='undefined'?require('../mechanics/elements'):globalThis.ElementLibrary
 check(!('loads' in model)||(Array.isArray(model.loads)&&model.loads.length===0),'Remove other loads before coupling. Omit loads or supply an empty array.')
 for(const name of ['steps','transient','modal','equations','obstacles','contact','gravity','inertia'])
  check(!(name in model),'Unsupported field '+name)
 check(!model.supports?.some(s=>s.basis),'Require zero Cartesian supports.')
 check(model.elements?.length<=500&&model.elements.every(e=>['Tet4','Hex8','Wedge6','Pyramid5'].includes(e.type)),'Use up to 500 first-order standard solids.')
 check(typeof group==='string'&&model.groups?.[group]?.length,'Select a wetted face group.')
 const loads=[{kind:'pressure',group,value:1}]
 const ctx=lib.prepare({...model,loads,transient:{dt,factors:[1,1]}},rt)
 check(!ctx.nonlinear&&!ctx.b.some(x=>x!==0)&&!ctx.d.some(x=>x!==0),'Require linear elastic solids without prestrain and zero prescribed supports.')
 const area=ctx.patches[0].area
 const F=ctx.expand(ctx.f)
 const direction=[0,1,2].map(j=>F.reduce((s,f)=>s+f[j],0)/area)
 check(finite(area)&&area>0&&Math.abs(Math.hypot(...direction)-1)<1e-10,'Wetted faces must be planar with parallel outward normals.')
 const points=model.groups[group].flat().map(i=>dot(model.nodes[i],direction))
 check(points.every(p=>Math.abs(p-points[0])<=1e-8*Math.sqrt(area)),'Wetted faces must lie in a single planar section.')
 const free=[]
 const map=Array.from(ctx.fixed,(fixed,i)=>fixed?-1:free.push(i)-1)
 check(free.length<=128,'Use at most 128 free structural DOFs.')
 const B=Float64Array.from(free,i=>ctx.f[i]/area)
 check(dot(B,B)>1e-24,'Wetted face has no free normal motion.')
 const M=matrix(free.length),K=matrix(free.length)
 ctx.cells.forEach(({h,local},c)=>{
  for(let a=0;a<h.length;a++)for(let b=0;b<h.length;b++){
   const i=map[h[a]],j=map[h[b]],k=a*h.length+b
   if(i<0||j<0)continue
   M[i][j]+=ctx.mass[c][k]
   K[i][j]+=local.k[k]
  }
 })
 function expand(u){
  const full=vector(ctx.n)
  free.forEach((id,i)=>full[id]=u[i])
  return ctx.expand(full).map(node=>node.slice(0,3))
 }
 return {M,K,B,area,expand}
}
function run(model,options,rt,sampleField){
 const {group,length,cells,rho,soundSpeed,pressure,dt,steps}=options
 for(const name of Object.keys(options))
  check(['group','length','cells','rho','soundSpeed','pressure','dt','steps'].includes(name),'Unsupported option '+name)
 check(Number.isInteger(cells)&&cells>=2&&cells<=300,'Use 2 to 300 acoustic cells.')
 check(Number.isInteger(steps)&&steps>=1&&steps<=20000,'Use 1 to 20000 steps.')
 check([length,rho,soundSpeed,dt].every(v=>finite(v)&&v>0)&&finite(pressure),'Require positive length, rho, soundSpeed, dt and finite pressure.')
 const dx=length/cells,bulk=rho*soundSpeed**2
 check(finite(bulk)&&bulk>0&&finite(dt*steps)&&dt<=dx/soundSpeed*(1+1e-12),'Resolve wave travel with time step ≤ cell length / sound speed.')
 const solid=structure(model,group,dt,rt)
 const {B,area}=solid,r=cells-1,n=r+B.length
 check((B.length**2+cells)*steps<=2e7,'Reduce step count or structure size.')
 // The sealed end has zero displacement. The moving end has displacement Bᵀu.
 const mass=rho*area*dx,k=bulk*area/dx
 const M=matrix(n),K=matrix(n),f=vector(n)
 for(let i=0;i<r;i++){
  M[i][i]=mass;K[i][i]=2*k
  if(i)K[i][i-1]=-k
 }
 for(let i=0;i<B.length;i++){
  K[r+i][r-1]=-k*B[i]
  f[r+i]=area*pressure*B[i]
  for(let j=0;j<=i;j++){
   M[r+i][r+j]=solid.M[i][j]+.5*mass*B[i]*B[j]
   K[r+i][r+j]=solid.K[i][j]+k*B[i]*B[j]
  }
 }
 const acceleration=factor(M,r)
 const midpoint=factor(M.map((row,i)=>row.map((m,j)=>m+.25*dt*dt*K[i][j])),r)
 const u=vector(n),v=vector(n),curves={}
 const initialEnergy=.5*area*length*pressure**2/bulk
 check(finite(initialEnergy)&&(!pressure||initialEnergy>0),'Invalid initial acoustic energy.')
 let peakDisplacement=0,peakSpeed=0,peakPressure=0,minPressure=Infinity,maxEnergyError=0
 for(let step=0;step<=steps;step++){
  const time=step*dt,us=u.subarray(r),vs=v.subarray(r)
  const y=dot(B,us),speed=dot(B,vs)
  const residual=product(K,u,r)
  for(let i=0;i<n;i++)residual[i]=f[i]-residual[i]
  // Subtract the inertia of the half fluid cell attached to the moving interface.
  const a=dot(B,acceleration(residual).subarray(r))
  const p=pressure-bulk*(y-u[r-1])/dx-.5*rho*dx*a
  let fluid=.25*mass*speed**2,structure=0
  for(let i=0;i<cells;i++){
   const strain=((i===r?y:u[i])-(i?u[i-1]:0))/dx
   fluid+=.5*area*dx*(pressure-bulk*strain)**2/bulk
   if(i<r)fluid+=.5*mass*v[i]**2
  }
  for(let i=0;i<B.length;i++)
   structure+=.5*(us[i]*dot(solid.K[i],us)+vs[i]*dot(solid.M[i],vs))
  const error=Math.abs(fluid+structure-initialEnergy)/(initialEnergy||1)
  check([time,p,y,speed,fluid,structure,error,p*area].every(finite),'Nonfinite coupled state.')
  peakDisplacement=Math.max(peakDisplacement,Math.abs(y))
  peakSpeed=Math.max(peakSpeed,Math.abs(speed))
  peakPressure=Math.max(peakPressure,Math.abs(p))
  minPressure=Math.min(minPressure,p)
  maxEnergyError=Math.max(maxEnergyError,error)
  sampleField?.(time,dt*steps,()=>({U:solid.expand(us)}))
  const sample=(name,z)=>(curves[name]??=[]).push([time,z])
  sample('Mean displacement · mm',y)
  sample('Interface pressure · MPa',p)
  sample('Mean normal velocity · mm/s',speed)
  sample('Structure energy · N mm',structure)
  sample('Fluid energy · N mm',fluid)
  sample('Energy balance · N mm',fluid+structure-initialEnergy)
  if(step===steps)break
  const rhs=product(M,v,r)
  for(let i=0;i<n;i++)rhs[i]+=.5*dt*residual[i]
  const mid=midpoint(rhs)
  for(let i=0;i<n;i++){u[i]+=dt*mid[i];v[i]=2*mid[i]-v[i]}
 }
 const summary={area,peakDisplacement,peakPressure,minPressure,peakSpeed,peakForce:area*peakPressure,
  maxEnergyError,initialEnergy,roundTrip:2*length/soundSpeed,steps}
 return {summary,curves,U:solid.expand(u.subarray(r)),V:solid.expand(v.subarray(r)),abscissa:'Time · s'}
}
const api={example,run}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMFSI=api
})()

