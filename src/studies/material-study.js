// Monotone uniaxial calibration and fixed-state constitutive data.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const finite=Number.isFinite
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
function check(ok,message){if(!ok)throw Error('Material study: '+message)}
function fields(o,keys,path){
 check(o&&typeof o==='object'&&!Array.isArray(o),path+' must be an object.')
 for(const k of Object.keys(o))check(keys.includes(k),'Unsupported '+path+'.'+k+'.')
}
function validate(p){
 fields(p,['E','nu','rho','plastic'],'material')
 check(finite(p.E)&&p.E>0&&finite(p.nu)&&p.nu>-1&&p.nu<.5,'Expected positive E and −1 < nu < 0.5.')
 if('rho' in p)check(finite(p.rho)&&p.rho>0,'Density must be positive in tonne/mm³.')
 if('plastic' in p){
  fields(p.plastic,['yield','H'],'plastic')
  const {yield:Y,H}=p.plastic
  check(finite(Y)&&Y>0&&finite(H)&&H>=0,'Use positive yield stress and nonnegative H in MPa.')
 }
 return p
}
function predict(p,x){
 const y=p.plastic
 if(!y||x<=y.yield/p.E)return p.E*x
 const Et=y.H/(1+y.H/p.E)
 return y.yield+Et*(x-y.yield/p.E)
}
// Search every admissible split. Within each interval the two straight
// lines may intersect freely, or the optimum is at a sample, or Et = 0.
function fit(samples){
 check(Array.isArray(samples)&&samples.length>=4&&samples.length<=2000,'Supply 4–2000 samples.')
 let prev=-1
 for(const a of samples){
  check(Array.isArray(a)&&a.length===2&&a.every(finite)&&a[0]>=0&&a[0]>prev&&a[1]>=0&&
   (a[0]!==0||a[1]===0),'Use increasing nonnegative strain, nonnegative stress and zero stress at zero strain.')
  prev=a[0]
 }
 const data=samples.filter(([x])=>x>0)
 check(data.length>=4,'Need at least four positive strain samples.')
 let best
 function candidate(E,Et,split){
  if(!(finite(E)&&E>0&&Et>=0&&Et<E&&finite(split)&&split>0))return
  let error=0
  for(const [x,y] of data){
   const stress=E*Math.min(x,split)+Et*Math.max(0,x-split)
   error+=(stress-y)**2
  }
  if(finite(error)&&(!best||error<best.error))best={E,Et,split,error}
 }
 for(let j=2;j<=data.length-2;j++){
  let xx=0,xy=0,mx=0,my=0
  for(let i=0;i<j;i++){
   const [x,y]=data[i]
   xx+=x*x;xy+=x*y
  }
  const E=xy/xx,a=data[j-1][0],b=data[j][0]
  for(let i=j;i<data.length;i++){
   mx+=data[i][0]/(data.length-j)
   my+=data[i][1]/(data.length-j)
  }
  let cov=0,varX=0
  for(let i=j;i<data.length;i++){
   const [x,y]=data[i]
   cov+=(x-mx)*(y-my);varX+=(x-mx)**2
  }
  for(const slope of [cov/varX,0]){
   const split=(my-slope*mx)/(E-slope)
   if(split>=a&&split<=b)candidate(E,slope,split)
  }
  for(const split of [a,b]){
   let aa=0,ab=0,bb=0,ay=0,by=0
   for(const [x,y] of data){
    const u=Math.min(x,split),v=Math.max(0,x-split)
    aa+=u*u;ab+=u*v;bb+=v*v;ay+=u*y;by+=v*y
   }
   const det=aa*bb-ab*ab
   candidate((ay*bb-ab*by)/det,(aa*by-ab*ay)/det,split)
   candidate(ay/aa,0,split)
  }
 }
 check(best&&best.E-best.Et>1e-6*best.E,'Could not resolve a positive elastic slope followed by yielding.')
 const {E,Et,split}=best
 const linear=data.reduce((s,[x,y])=>s+x*y,0)/data.reduce((s,[x])=>s+x*x,0)
 const linearError=data.reduce((s,[x,y])=>s+(linear*x-y)**2,0)
 check(best.error<linearError,'A single elastic slope already fits as well as the bilinear law.')
 check(E-Et>=.1*E,'The fitted slope drop is below 10%. Yielding is not resolved.')
 // Upper tail of the F(2, n-3) test for the two extra parameters. The level
 // tightens with the number of searched splits and is relaxed for few samples.
 const dof=data.length-3,level=Math.min(.1,Math.max(.001,.05/dof))
 check((best.error/linearError)**(dof/2)<=level,'Yielding does not improve significantly on a single elastic slope. Supply more or less noisy samples.')
 return {E,plastic:{yield:E*split,H:Et/(1-Et/E)}}
}
function bracket(axis,value,label,log){
 check(Array.isArray(axis)&&axis.length>0&&axis.length<=128,label+' axis must contain 1–128 values.')
 let i=0
 for(let j=0;j<axis.length;j++){
  const a=axis[j]
  check(finite(a)&&(log?a>0:a>=-273.15)&&(!j||a>axis[j-1]),'Invalid or unsorted '+label+' axis.')
  if(a<=value)i=j
 }
 check(finite(value)&&value>=axis[0]&&value<=axis.at(-1),label+' outside the tabulated range.')
 if(value===axis[i])return [i,i,0]
 const f=log?Math.log:x=>x
 const fraction=(f(value)-f(axis[i]))/(f(axis[i+1])-f(axis[i]))
 check(finite(fraction)&&fraction>=0&&fraction<=1,'Unresolved '+label+' interval.')
 return [i,i+1,fraction]
}
function tableAtRate({table,rate}){
 fields(table,['temperatures','rates','values'],'table')
 const {temperatures,rates,values}=table
 bracket(temperatures,temperatures?.[0],'Temperature',false)
 const [i,j,t]=bracket(rates,rate,'Strain rate',true)
 check(Array.isArray(values)&&values.length===temperatures.length,'Supply one property row per temperature.')
 for(const row of values){
  check(Array.isArray(row)&&row.length===rates.length,'Supply one material per rate in each row.')
  for(const p of row){
   validate(p)
   for(const k of ['plastic','rho'])check((k in p)===(k in values[0][0]),'All entries must use the same material fields.')
  }
 }
 return temperature=>{
  const [a,b,s]=bracket(temperatures,temperature,'Temperature',false)
  const blend=f=>{
   const row=r=>(1-t)*f(values[r][i])+t*f(values[r][j])
   return (1-s)*row(a)+s*row(b)
  }
  const p={E:blend(q=>q.E),nu:blend(q=>q.nu)}
  if(values[0][0].rho)p.rho=blend(q=>q.rho)
  if(values[0][0].plastic)p.plastic={yield:blend(q=>q.plastic.yield),H:blend(q=>q.plastic.H)}
  return validate(p)
 }
}
function evaluate(o){
 fields(o,['samples','nu','rho','table','temperature','rate','target'],'options')
 check(!('target' in o)||typeof o.target==='string'&&o.target.trim(),'Target must be a material name or * for base properties.')
 if('table' in o){
  check(!('samples' in o||'nu' in o||'rho' in o),'Use either table lookup or calibration.')
  return tableAtRate(o)(o.temperature)
 }
 check(!('temperature' in o||'rate' in o),'Provide a property table for a temperature and strain rate.')
 return validate({...fit(o.samples),nu:o.nu,...('rho' in o?{rho:o.rho}:{})})
}
function run(model,options){
 const p=evaluate(options)
 const summary={'E · MPa':p.E,'Poisson ratio':p.nu},curves={}
 if(p.rho)summary['Density · tonne/mm³']=p.rho
 if(p.plastic){
  summary['Yield · MPa']=p.plastic.yield
  summary['Hardening H · MPa']=p.plastic.H
  summary['Tangent · MPa']=p.plastic.H/(1+p.plastic.H/p.E)
  summary['Yield strain']=p.plastic.yield/p.E
 }
 const limit=options.samples?.at(-1)[0]??.01
 const axis=seq(101,i=>limit*(i/100))
 if(p.plastic&&p.plastic.yield/p.E<limit)axis.push(p.plastic.yield/p.E)
 curves['Uniaxial model · MPa']=Array.from(new Set(axis)).sort((a,b)=>a-b).map(x=>[x,predict(p,x)])
 if(options.samples){
  const samples=options.samples
  curves['Samples · MPa']=structuredClone(samples)
  const diff=samples.map(([x,y])=>Math.abs(y-predict(p,x)))
  summary['RMSE · MPa']=Math.sqrt(diff.reduce((s,d)=>s+d*d,0)/diff.length)
  summary['Max error · MPa']=Math.max(...diff)
  summary['Samples']=samples.length
 }else{
  summary['Temperature · °C']=options.temperature
  summary['Strain rate · 1/s']=options.rate
 }
 check(Object.values(summary).every(finite)&&curves['Uniaxial model · MPa'].every(a=>a.every(finite)),'Non-finite material prediction.')
 return {summary,curves,abscissa:'Strain · mm/mm',material:p}
}
function targets(model,options,p,lib){
 const {target='*'}=options,base=target==='*'
 check(!Object.hasOwn(model.materials||{},'*'),'Rename material * before transfer.')
 check(base||Object.hasOwn(model.materials||{},target),'Unknown target material.')
 check(!model.steps?.restart&&!model.transient?.restart,'Remove the restart state before changing the law.')
 if(p.plastic)check((model.steps||model.transient)&&!model.contact,'J2 needs stepped or transient loading without hard contact.')
 const top=lib.topology(model)
 const ids=[]
 for(const {e,pr,t,id} of top.cells){
  if(base)check(e.material==null,'Select a named target to avoid changing inherited properties.')
  else if(e.material!==target)continue
  ids.push(id)
  check(t.dim===3&&!pr.layers&&!pr.orthotropic&&!pr.hyperelastic&&!pr.interface,'Select a 3D isotropic solid region.')
  check(!['E','nu','plastic','catalog',...('rho' in p?['rho']:[])].some(k=>Object.hasOwn(e.props||{},k)),'Remove local material overrides before transfer.')
  if(p.plastic)check(e.type!=='Hex8I'&&!pr.mixed&&!pr.bbar&&!pr.eigen,'J2 requires ordinary solid interpolation without eigenstrain.')
  else check(!pr.plastic,'Remove existing plasticity explicitly before elastic transfer.')
 }
 check(ids.length,'No elements use the selected material.')
 const out=structuredClone(model)
 const data=base?(out.props??={}):out.materials[target]
 delete data.catalog
 return {out,data,ids}
}
function transfer(model,options,result){
 const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
 const p=evaluate(options)
 check(result?.material&&JSON.stringify(p)===JSON.stringify(result.material),'Source material changed. Run the study again.')
 const {out,data}=targets(model,options,p,lib)
 Object.assign(data,p)
 lib.topology(out)
 return out
}
// One-way link. Fix the rate for every cell and use the same temperature
// averaging rule as thermal expansion. Never extrapolate a material state.
function transferField(model,options,nodalT){
 const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
 const heat=node?require('./thermal-study'):globalThis.GFEMThermal
 fields(options,['table','temperature','rate','target'],'field options')
 check(options.table,'A temperature-rate table is required for field transfer.')
 check(!('target' in options)||typeof options.target==='string'&&options.target.trim(),'Use a material name or * for base properties.')
 check(!model.steps&&!model.transient&&!model.modal&&!model.contact&&!model.obstacles,'Field transfer requires a linear static structural model.')
 const sample=tableAtRate(options),temps=options.table.temperatures
 const first=sample(temps[0])
 check(!first.plastic,'Field transfer requires an elastic table without plasticity.')
 if('temperature' in options)sample(options.temperature)
 const {out,ids}=targets(model,options,first,lib)
 const means=heat.cellMeans(model,nodalT)
 // Only solved fields get roundoff tolerance. Check user input strictly above.
 const lo=temps[0],hi=temps.at(-1)
 function endpoint(t){
  const bound=t<lo?lo:t>hi?hi:t
  return Math.abs(t-bound)<=64*Number.EPSILON*Math.max(273.15,Math.abs(bound))?bound:t
 }
 for(const id of ids){
  const e=out.elements[id]
  check(e.nodes.every(j=>{const t=endpoint(nodalT[j]);return t>=lo&&t<=hi}),'Nodal temperature outside the tabulated range at element '+(id+1)+'.')
  const material=sample(endpoint(means[id]))
  e.props={...e.props,...material}
 }
 const top=lib.topology(out)
 for(const c of top.cells)check(!c.pr.mixed&&!c.pr.plastic&&!c.pr.orthotropic&&!c.pr.hyperelastic,'Use ordinary isotropic solids for thermal coupling.')
 return out
}
function coupon(){
 const m=structuredClone((node?require('../models/advanced-examples'):globalThis.advancedExamples).j2)
 m.name='Synthetic uniaxial coupon'
 m.notes='Prescribed 1% axial strain. Free lateral contraction.'
 m.loads=[]
 m.props={E:200000,nu:.3}
 m.supports.push({group:'Tip',values:[.4,null,null]})
 m.steps={factors:[.05,.1,.2,.4,.6,.8,1]}
 return m
}
function example(){
 const samples=[0,.00025,.0005,.001,.0015,.002,.003,.005,.008,.01].map(x=>[x,x<=.00125?200000*x:250+2000*(x-.00125)])
 return {model:coupon(),options:{samples,nu:.3,target:'*'}}
}
function tabulated(){
 const card=(E,Y,H)=>({E,nu:.3,rho:7.8e-9,plastic:{yield:Y,H}})
 const table={temperatures:[20,220],rates:[.001,.1],values:[
  [card(200000,250,2000),card(200000,280,2400)],
  [card(180000,180,1600),card(180000,210,2000)]
 ]}
 return {model:coupon(),options:{table,temperature:120,rate:.01,target:'*'}}
}
function linkedExample(){
 const model=(node?require('../models/element-examples'):globalThis.elementExample)('Hex8')
 model.name='Hot-end softening under tension'
 model.notes='Synthetic elastic table at fixed rate. Steady conduction from 220 °C to 20 °C. Root fixed, tip traction 60 MPa.'
 model.props={E:70000,nu:.3,rho:2.7e-9}
 model.loads=[{group:'Tip',kind:'traction',vector:[60,0,0]}]
 const state=E=>({E,nu:.3})
 const table={temperatures:[20,220],rates:[.001,.1],values:[
  [state(68000),state(72000)],[state(48000),state(52000)]
 ]}
 return {model,options:{table,temperature:120,rate:.01,target:'*'},
  thermal:{k:205,alpha:23,reference:20,boundaries:[{group:'Root',temperature:20},{group:'Tip',temperature:220}]}}
}
const api={run,transfer,transferField,example,tabulated,linkedExample}
if(node)module.exports=api
else globalThis.GFEMMaterialStudy=api
})()

