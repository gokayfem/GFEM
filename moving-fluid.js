// Moving tetrahedral fluid and solid. Mechanics units, tied material interface.
;(()=>{
'use strict'
const node=typeof module!=='undefined', f64=n=>new Float64Array(n)
const sub=(a,b)=>a.map((v,i)=>v-b[i])
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const positive=x=>Number.isFinite(x)&&x>0
function check(ok,msg){if(!ok)throw Error('Moving fluid · '+msg)}
function fields(o,keys){
 check(o&&typeof o==='object'&&!Array.isArray(o),'Expected an object.')
 for(const k of Object.keys(o))check(keys.split(' ').includes(k),'Unsupported field '+k)
}
function example(N=4,layers=1){
 check(Number.isInteger(N)&&N>=2&&Number.isInteger(layers)&&layers>=1,'Require integer N ≥ 2 and layers ≥ 1.')
 check(18*N*N*layers<=10000,'Chamber exceeds 10,000 elements.')
 const interfacePlane=2*layers
 const nodes=[],elements=[],supports=[]
 const id=(i,j,k)=>i+(N+1)*(j+(N+1)*k)
 for(let k=0;k<=3*layers;k++)for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
  nodes.push([8*i/N,8*j/N,k<=interfacePlane?2*k/layers:4+(k-interfacePlane)/layers])
  const x=i===0||i===N,y=j===0||j===N
  const vals=k>=interfacePlane&&(x||y)?[0,0,0]:[x?0:null,y?0:null,k===0?0:null]
  if(vals.includes(0))supports.push({nodes:[id(i,j,k)],values:vals})
 }
 for(let k=0;k<3*layers;k++)for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const a=id(i,j,k),b=id(i+1,j,k),c=id(i+1,j+1,k),d=id(i,j+1,k)
  const e=id(i,j,k+1),f=id(i+1,j,k+1),g=id(i+1,j+1,k+1),h=id(i,j+1,k+1)
  for(const pair of [[b,c],[c,d],[d,h],[h,e],[e,f],[f,b]])
   elements.push({type:'Tet4',nodes:[a,...pair,g],material:k>=interfacePlane?'Lid':'Fluid'})
 }
 const model={name:'Sealed chamber with a flexible lid',type:'Tet4',mode:'solid',nodes,elements,supports,loads:[],groups:{},
  notes:'Use Moving fluid. The Fluid ID designates pressure-only cells. E and nu for that region are unused display placeholders.',
  materials:{Fluid:{rho:1e-9,E:5,nu:0},Lid:{rho:1.1e-9,E:3,nu:.25,hyperelastic:true}}}
 return {model,options:{fluid:'Fluid',bulk:5,pressure:.05,dt:6e-7,steps:360}}
}
function prepare(m,o){
 fields(m,'name notes type mode nodes elements supports loads groups materials')
 fields(o,'fluid bulk pressure dt steps velocity')
 check(positive(o.bulk)&&Number.isFinite(o.pressure)&&Math.abs(o.pressure)<.25*o.bulk,'Use positive bulk modulus K and |p₀| < 0.25 K.')
 check(typeof o.fluid==='string'&&Object.hasOwn(m.materials||{},o.fluid),'Select a fluid material ID.')
 check(Array.isArray(m.loads)&&!m.loads.length,'Only pressure preload and initial velocity drive this study.')
 check(positive(o.dt)&&Number.isInteger(o.steps)&&o.steps>0&&o.steps<=20000&&Number.isFinite(o.steps*o.dt),'Require a positive dt and 1–20,000 steps.')
 const lib=node?require('./elements'):globalThis.ElementLibrary
 lib.topology(m)
 const {nodes:X,elements}=m,n=X.length*3
 check(elements.length*o.steps<=5e6,'Reduce cell or step count.')
 const mf=f64(n),ms=f64(n),fixed=new Uint8Array(n),ids=new Uint32Array(4*elements.length),g=f64(16*elements.length),faces=new Map(),ties=new Set()
 const initial=f64(n)
 let volFluid=0,dtLimit=Infinity
 // The topology check bounds node indices below 12,000. Three base-N
 // digits fit exactly in a JS number. Store winding and phase in the sign
 // and magnitude, reserving zero for an already paired face.
 function face(a,b,c,fluid){
  const lo=Math.min(a,b,c),hi=Math.max(a,b,c),mid=a+b+c-lo-hi
  const key=(lo*X.length+mid)*X.length+hi
  const sign=((a>b)^(b>c)^(a>c))?-1:1
  const old=faces.get(key)
  if(old===undefined){faces.set(key,sign*(fluid?2:1));return}
  check(old*sign<0,'Nonmanifold or overlapping face.')
  if((Math.abs(old)===2)!==fluid){ties.add(a);ties.add(b);ties.add(c)}
  faces.set(key,0)
 }
 for(let index=0;index<elements.length;index++){
  const e=elements[index]
  fields(e,'type nodes material')
  check(e.type==='Tet4'&&Object.hasOwn(m.materials,e.material),'Require Tet4 with named materials.')
  const fluid=e.material===o.fluid, pr=m.materials[e.material]
  fields(pr,'E nu rho hyperelastic')
  const {E,nu,rho}=pr
  check(positive(rho),'Each material needs reference density.')
  check(fluid?pr.hyperelastic===undefined:pr.hyperelastic===true&&positive(E)&&Number.isFinite(nu)&&nu>=0&&nu<.5,
    'Solid materials must be compressible neo-Hookean with 0 ≤ ν < 0.5. Fluid cells use pressure only.')
  const mu=E/(2*(1+nu)),lam=2*mu*nu/(1-2*nu)
  const cell=e.nodes,D=cell.slice(1).map(i=>sub(X[i],X[cell[0]]))
  const rows=D.map((_,i)=>cross(D[(i+1)%3],D[(i+2)%3])),det=dot(D[0],rows[0]),vol=det/6
  check(positive(vol),'Invalid reference volume.')
  const grad=rows.map(row=>row.map(v=>v/det))
  grad.unshift([0,1,2].map(j=>-grad[0][j]-grad[1][j]-grad[2][j]))
  const base=16*index
  for(let a=0;a<4;a++)g.set(grad[a],base+3*a)
  g[base+12]=vol;g[base+13]=fluid?o.bulk:mu;g[base+14]=fluid?o.pressure:lam;g[base+15]=+fluid
  ids.set(cell,4*index)
  if(fluid)volFluid+=vol
  const mass=fluid?mf:ms,speed=Math.sqrt((fluid?o.bulk:lam+2*mu)/rho)
  for(const r of grad)dtLimit=Math.min(dtLimit,.20/(speed*Math.hypot(...r)))
  for(const a of cell)for(let d=0;d<3;d++)mass[3*a+d]+=rho*vol/4
  const [a,b,c,d]=cell
  face(a,c,b,fluid);face(a,b,d,fluid);face(a,d,c,fluid);face(b,c,d,fluid)
 }
 check(o.dt<=dtLimit,'Time step exceeds the reference acoustic limit of '+dtLimit+' s.')
 check(ties.size,'Fluid and solid must share triangular faces.')
 for(const s of m.supports){
  fields(s,'nodes group values')
  const ids=s.group!==undefined?m.groups?.[s.group]?.flat():s.nodes
  check(!(s.nodes&&s.group!==undefined)&&ids?.length&&s.values?.length===3&&s.values.includes(0)&&
    [...s.values].every(x=>x===null||x===0),'Require zero Cartesian restraints.')
  for(const a of ids){
   check(Number.isInteger(a)&&X[a],'Invalid restraint node.')
   s.values.forEach((v,j)=>{if(v===0)fixed[3*a+j]=1})
  }
 }
 if(o.velocity!==undefined){
  check(Array.isArray(o.velocity)&&o.velocity.length===X.length&&Array.from(o.velocity).every(v=>Array.isArray(v)&&v.length===3&&[...v].every(Number.isFinite)),'Require XYZ velocities for every node.')
  initial.set(o.velocity.flat())
 }
 for(let i=0;i<n;i++){
  check(positive(mf[i]+ms[i]),'Invalid mass or unused node.')
  check(!mf[i]||!ms[i]||ties.has(Math.floor(i/3)),'Edge and vertex contacts require full connected faces.')
  check(!fixed[i]||initial[i]===0,'Nonzero velocity on a restrained coordinate.')
 }
 check(mf.some((v,i)=>v&&ms[i]&&!fixed[i]),'The interface is fixed.')
 return {x:Float64Array.from(X.flat()),ids,g,mf,ms,fixed,initial,ties,volFluid,dtLimit}
}

function run(model,options,rt,sample){
 const {steps,dt,pressure,bulk}=options
 const {x,ids,g,mf,ms,fixed,initial:v,ties,volFluid,dtLimit}=prepare(model,options)
 rt??=node?require('./bridge')(require('node:fs').readFileSync(__dirname+'/gfem.wasm')):makeGFEM(gfemBytes)
 const n=x.length,m=ids.length/4,Y=x.slice(),a=f64(n),out=f64(2*n+3*m)
 const columns=['Interface motion · mm','Mean pressure · MPa','Volume change · mm³','Work on solid · N·mm','Solid energy · N·mm','Fluid energy · N·mm','Total energy · N·mm']
 const curves=Object.fromEntries(columns.map(c=>[c,[]]))
 const triples=z=>Array.from({length:n/3},(_,i)=>Array.from(z.subarray(3*i,3*i+3)))
 const U=()=>triples(x.map((y,i)=>y-Y[i]))
 const cellPressure=()=>Array.from({length:m},(_,e)=>g[16*e+15]?out[2*n+3*e+1]:null)
 const z=pressure/bulk
 // Shift the potential minimum to zero, giving an energy scale even at rest.
 const stored=bulk*volFluid*(-z-Math.log1p(-z))
 let maxError=0,energy0,solid0,defect=0,minJ=1,Pold=0,work=0,peak=0,maxP=0
 // Keep the immutable topology and reference gradients resident for this
 // run only. A call-only runtime still receives ordinary typed arrays.
 let connectivity,reference
 try{
  connectivity=rt.alloc?.(ids)
  reference=rt.alloc?.(g)
  for(let k=0;k<=steps;k++){
   if(k)for(let i=0;i<n;i++){
    v[i]+=.5*dt*a[i]
    x[i]+=dt*v[i]
   }
   rt.call('gfem_coupled',connectivity??ids,reference??g,x,out)
   let ef=stored,es=0,power=0,u=0,pv=0,volume=0
   for(let i=0;i<n;i++){
    if(fixed[i])continue
    a[i]=(out[i]+out[n+i])/(mf[i]+ms[i])
    if(k)v[i]+=.5*dt*a[i]
    ef+=.5*mf[i]*v[i]*v[i];es+=.5*ms[i]*v[i]*v[i]
    if(mf[i]&&ms[i])power+=v[i]*(out[i]-mf[i]*a[i])
   }
   if(k)work+=dt*(Pold+power)*.5
   Pold=power
   for(let e=0;e<m;e++){
    const b=2*n+3*e,J=out[b],W=out[b+2]
    minJ=Math.min(minJ,J)
    if(g[16*e+15]){
     const p=out[b+1],V=J*g[16*e+12]
     pv+=p*V;volume+=V;ef+=W
     maxP=Math.max(maxP,Math.abs(p))
    }else es+=W
   }
   for(const i of ties){
    const j=3*i
    u=Math.max(u,Math.hypot(x[j]-Y[j],x[j+1]-Y[j+1],x[j+2]-Y[j+2]))
   }
   peak=Math.max(peak,u)
   const energy=ef+es
   if(!k){energy0=energy;solid0=es}
   const scale=Math.max(Math.abs(energy0),1e-12*bulk*volFluid)
   maxError=Math.max(maxError,Math.abs(energy-energy0)/scale)
   defect=Math.max(defect,Math.abs(work-(es-solid0))/scale)
   check(Number.isFinite(maxError)&&maxError<.10,'Energy error exceeded 10%. Reduce dt and inspect distortion.')
   const row=[u,pv/volume,volume-volFluid,work,es,ef,energy]
   row.forEach((q,i)=>curves[columns[i]].push([dt*k,q]))
   sample?.(dt*k,steps*dt,()=>({U:U(),cellPressure:cellPressure()}))
  }
 }finally{
  reference?.dispose()
  connectivity?.dispose()
 }
 const summary={'Interface nodes':ties.size,'Peak interface motion · mm':peak,peakPressure:maxP,minJ,maxEnergyError:maxError,
  'Relative work defect':defect,'Work on solid · N·mm':work,'Reference dt limit · s':dtLimit}
 const result={summary,curves,abscissa:'Time · s',U:U(),V:triples(v),cellPressure:cellPressure()}
 if(maxError>.01||defect>.01)result.warning='Energy or interface work error exceeds 1% of the initial energy. Reduce the time step.'
 return result
}
const api={example,prepare,run}
if(node)module.exports=api
else globalThis.GFEMMovingFluid=api
})()
