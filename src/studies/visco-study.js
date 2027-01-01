// Uniform full-tensor generalized Maxwell spectrum, simultaneous step loads.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const zeros=n=>new Float64Array(n)
function check(ok,why){if(!ok)throw Error('Viscoelasticity: '+why)}
const positive=x=>Number.isFinite(x)&&x>0
const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0)
function spectrum(branches,rt){
 check(Array.isArray(branches)&&branches.length>=1&&branches.length<=32,'Use 1–32 Maxwell branches.')
 let equilibrium=1
 for(const b of branches){
  check(b&&Object.keys(b).every(k=>['tau','fraction'].includes(k))&&positive(b.tau)&&positive(b.fraction),'Each branch requires positive tau in seconds and positive fraction.')
  equilibrium-=b.fraction
 }
 check(equilibrium>1e-10,'Branch fractions must sum to less than one with a positive equilibrium spring.')
 // Unit step stress: w_j = sqrt(g_j/tau_j) times branch strain.
 // w' = -(diag(1/tau)-a aᵀ) w. This matrix is SPD for sum g < 1.
 const n=branches.length,K=zeros(n*n),I=zeros(n*n),rates=zeros(n),V=zeros(n*n)
 const a=branches.map(b=>Math.sqrt(b.fraction/b.tau))
 for(let i=0;i<n;i++){
  I[i*n+i]=1
  for(let j=0;j<n;j++)K[i*n+j]=(i===j?1/branches[i].tau:0)-a[i]*a[j]
 }
 rt.call('gfem_modes',K,I,V,rates)
 const modes=branches.map((_,i)=>{
  const row=V.subarray(i*n,(i+1)*n)
  check(positive(rates[i]),'Unresolved creep rate. Check branch time scales.')
  return {row,rate:rates[i],c:dot(row,a)}
 })
 return t=>{
  let G=equilibrium,J=1,GD=equilibrium
  const w=zeros(n)
  for(const {tau,fraction} of branches){
   const b=Math.exp(-t/tau)
   G+=fraction*b
   GD+=fraction*b*b
  }
  for(const {row,rate,c} of modes){
   J+=c*c*(-Math.expm1(-rate*t))/rate
   const s=c*Math.exp(-rate*t)
   for(let i=0;i<n;i++)w[i]+=row[i]*s
  }
  let GF=equilibrium*J*J,stress=equilibrium*J
  for(let i=0;i<n;i++){
   const q=w[i]/a[i]
   GF+=branches[i].fraction*q*q
   stress+=branches[i].fraction*q
  }
  check(Math.abs(stress-1)<1e-8&&positive(GF)&&positive(GD),'Creep stress consistency failed. Review spectrum conditioning.')
  return {G,J,GF,GD}
 }
}
function run(model,options,rt,sampleField){
 const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
 check(options&&Object.keys(options).every(k=>['branches','group','axis','duration','steps'].includes(k)),'Expected branches, group, axis, duration and steps.')
 const {branches,group,axis,duration,steps}=options
 check(positive(duration)&&Number.isInteger(steps)&&steps>=1&&steps<=10000&&duration/steps>0,'Use positive duration and 1–10,000 intervals.')
 check(Number.isInteger(axis)&&axis>=0&&axis<=2,'Axis must be 0, 1 or 2.')
 check(typeof group==='string'&&Object.hasOwn(model.groups||{},group)&&model.groups[group].length,'Select a nonempty observation group.')
 check(!model.steps&&!model.modal&&!model.transient&&!model.contact&&!model.obstacles&&!model.equations?.length&&!model.supports?.some(s=>s.basis),'Use static loads and direct displacement conditions only.')
 const top=lib.topology(model)
 for(const {t,pr,e} of top.cells)
  check(t.dim===3&&e.type!=='Hex8I'&&!pr.mixed&&!pr.bbar&&!pr.eigen&&!pr.orthotropic&&!pr.plastic&&!pr.hyperelastic&&!pr.interface&&!pr.viscosity&&!pr.layers,'Use ordinary isotropic 3D displacement solids without eigenstrain.')
 const ctx=lib.prepare(model,rt)
 const {n,index,fixed,expand,f,d,apply,cells}=ctx
 const sample=spectrum(branches,ctx.rt)
 const ids=[...new Set(model.groups[group].flat())].map(i=>index[i][axis])
 check(ids.every(i=>i>=0)&&ids.length*(steps+1)<=2e7,'Invalid or oversized observation history.')
 const K=cells.map(c=>c.local.k),factor=ctx.build(K),zero=zeros(n)
 const uF=factor.solve(f,zero),uD=factor.solve(zero,d)
 factor.dispose?.()
 const kF=apply(K,uF),kD=apply(K,uD)
 const energyF=.5*dot(uF,kF),energyD=.5*dot(uD,kD)
 let residual=0,scale=1
 for(let i=0;i<n;i++){
  scale=Math.max(scale,Math.abs(f[i]),Math.abs(kF[i]),Math.abs(kD[i]))
  if(!fixed[i])residual=Math.max(residual,Math.abs(kF[i]-f[i]),Math.abs(kD[i]))
 }
 check(residual<=1e-7*scale&&Math.abs(dot(uD,kF))<=1e-7*Math.max(1,energyF,energyD),'Elastic equilibrium or orthogonality check failed.')
 const displacement=J=>expand(uD.map((v,i)=>v+J*uF[i]))
 const sum=x=>ids.reduce((s,i)=>s+x[i],0)
 const meanD=sum(uD)/ids.length,meanF=sum(uF)/ids.length
 const RF=sum(kF.map((v,i)=>fixed[i]?v-f[i]:0)),RD=sum(kD.map((v,i)=>fixed[i]?v:0))
 const history=[]
 let previous=0
 for(let i=0;i<=steps;i++){
  const time=duration*(i/steps)
  const {G,J,GF,GD}=sample(time)
  const stored=GD*energyD+GF*energyF
  // Instantaneous jump work plus subsequent free-load creep work.
  const work=energyD+energyF*(2*J-1),loss=work-stored
  const tolerance=1e-8*Math.max(1,Math.abs(work))
  check(Number.isFinite(work)&&stored>=-tolerance&&loss>=previous-tolerance,'Energy consistency failed.')
  previous=Math.max(0,loss)
  history.push({time,G,J,mean:meanD+J*meanF,reaction:RF+G*RD,stored,work,dissipated:previous})
  sampleField?.(time,duration,()=>({U:displacement(J)}))
 }
 const end=history.at(-1)
 const curves={}
 for(const [key,label] of Object.entries({mean:'Group mean · mm',reaction:'Support reaction · N',G:'Relaxation ratio',J:'Creep ratio',stored:'Stored energy · N·mm',dissipated:'Dissipation · N·mm'}))
  curves[label]=history.map(v=>[v.time,v[key]])
 const summary={'Initial mean · mm':history[0].mean,'Final mean · mm':end.mean,'Initial reaction · N':history[0].reaction,
  'Final reaction · N':end.reaction,'Final stored · N·mm':end.stored,'Dissipation · N·mm':end.dissipated,
  'Relaxation ratio':end.G,'Creep ratio':end.J,'Basis residual · N':residual}
 check(Object.values(summary).every(Number.isFinite),'Nonfinite result.')
 return {summary,curves,history,U:displacement(end.J),R:expand(kF.map((v,i)=>fixed[i]?v-f[i]+end.G*kD[i]:0))}
}
function example(){
 const model=structuredClone((node?require('../models/advanced-examples'):globalThis.advancedExamples).j2)
 delete model.steps
 model.name='Maxwell stress relaxation'
 model.notes='40 mm gauge length with free lateral contraction. End extension held at 0.04 mm.'
 model.props={E:2000,nu:.3}
 model.loads=[]
 model.supports.push({group:'Tip',values:[.04,null,null]})
 return {model,options:{branches:[{fraction:.35,tau:8},{fraction:.25,tau:24}],duration:60,steps:120,group:'Tip',axis:0}}
}
function creep(){
 const x=example()
 x.model.name='Maxwell creep'
 x.model.notes='Uniform 2 MPa end traction held after initial loading.'
 x.model.supports.pop()
 x.model.loads=[{kind:'traction',group:'Tip',vector:[2,0,0]}]
 return x
}
const api={run,example,creep}
if(node)module.exports=api
else globalThis.GFEMVisco=api
})()
