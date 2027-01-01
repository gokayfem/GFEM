// Schur complement for unilateral rigid obstacles. Cache only compliance
// columns for points that violate a gap during this load history.
;(()=>{
'use strict'
const Z=n=>new Float64Array(n)
function check(ok,msg){if(!ok)throw Error('Hard contact. '+msg)}
const dot=(B,x)=>{let y=0;for(const [i,a] of B)y+=a*x[i];return y}
function solveHardContact(ctx){
 const {m,contacts:points,rt,build,cells,n,index,f,b,d,apply,expand,T,restrict,fixed}=ctx
 const {factors,supportFactors=factors}=m.steps
 const validate=typeof module!=='undefined'?require('../project/contract'):globalThis.validateElementModel
 validate.history(m)
 check(factors.length*index.length<=200000&&points.length<=20000&&
       factors.length*points.length<=1e6,'History or contact surface too large.')
 const {tolerance:tol=1e-8,maxSweeps=50000,friction:mu=0}=m.contact
 const mask=T?.constrained||fixed,K=cells.map(c=>c.local.k),zero=Z(n)
 const width=mu?3:1
 const terms=points.flatMap(p=>[p.B,...(p.tangents||[])])
 const solver=build(K),lambda=Z(terms.length),frames=[],active=[],columns=new Map()
 let W,faces,u,extraInternal,lastF,work=0,previous=zero,frictionWork=0
 function add(k){
  const rhs=Z(n)
  for(const [i,w] of terms[k])rhs[i]+=w
  // Homogeneous displacement including zero offsets on reduced equations.
  const du=solver.solve(rhs,zero,0)
  columns.set(k,du);active.push(k)
 }
 function assemble(start){
  const size=active.length,a=Z(size*size)
  for(let i=0;i<start;i++)a.set(W.subarray(i*start,(i+1)*start),i*size)
  for(let i=start;i<size;i++){
   const x=columns.get(active[i])
   for(let j=0;j<=i;j++)a[i*size+j]=a[j*size+i]=dot(terms[active[j]],x)
  }
  W=a
 }
 for(let j=0;j<factors.length;j++){
  const factor=factors[j],supportFactor=supportFactors[j]
  lastF=ctx.loadAt?ctx.loadAt(j):f.map(x=>x*factor)
  const free=solver.solve(lastF.map((v,i)=>v+b[i]),d.map(v=>v*supportFactor),supportFactor)
  const delta=free.map((v,i)=>v-previous[i])
  const gaps=terms.map((B,k)=>k%width?dot(B,delta):points[k/width].g0+dot(B,free))
  u=free.slice()
  let iterations=0,passes=0
  while(true){
   let missing=[]
   points.forEach(({B,g0},i)=>{
    if(!columns.has(i*width)&&g0+dot(B,u)<-tol)
     for(let t=0;t<width;t++)missing.push(i*width+t)
   })
   if(!missing.length&&(passes||!active.length))break
   // A broad initial overlap may leave only a narrow band in contact.
   // For large frictionless surfaces start with the deepest violation
   // per face. Recheck every omitted station after each restricted solve.
   if(!mu&&(missing.length>256||active.length>=64&&missing.length>32)){
    const deepest=new Map()
    for(const k of missing){
     const {face,g0,B}=points[k],g=g0+dot(B,u)
     if(!deepest.has(face)||g<deepest.get(face).g)deepest.set(face,{k,g})
    }
    missing=Array.from(deepest.values()).sort((a,b)=>a.g-b.g).slice(0,64).map(q=>q.k)
   }
   if(missing.length){
    const start=active.length,end=start+missing.length
    check(end<=1024&&end*n<=8e6&&end*solver.info.entries<=1e9,'Contact compliance budget exceeded. Reduce the contact region.')
    if(solver.columns){
     for(let j=0;j<missing.length;j+=24){
      const ids=missing.slice(j,j+24)
      solver.columns(ids.map(k=>terms[k])).forEach((du,h)=>{
       columns.set(ids[h],du);active.push(ids[h])
      })
     }
    }else missing.forEach(add)
    assemble(start)
   }
   const count=active.length,g=Float64Array.from(active,i=>gaps[i])
   const force=Float64Array.from(active,i=>lambda[i]),stats=Z(2)
   try{
    if(mu)rt.call('gfem_friction',W,g,Float64Array.of(tol*.5,maxSweeps,mu),force,stats)
    else rt.call('gfem_contact_qp',W,g,Float64Array.of(tol*.5,maxSweeps),force,stats)
   }
   catch(e){throw Error('Hard contact failed at step '+(j+1)+'. Check incompatible prescribed penetration, tolerance and sweep limit. '+e.message)}
   iterations+=stats[0];passes++
   work+=count*count*(stats[0]+1)
   check(work<=6e9,'History sweep budget exceeded.')
   u=free.slice()
   active.forEach((key,i)=>{
    const x=columns.get(key)
    lambda[key]=force[i]
    if(force[i])for(let h=0;h<n;h++)u[h]+=force[i]*x[h]
   })
  }
  let maxPressure=0,maxPenetration=0,gapError=0,activeArea=0,slidingArea=0,stickingArea=0,maxShear=0
  const total=[0,0,0],netFriction=[0,0,0],motion=u.map((v,i)=>v-previous[i])
  const patches=new Map()
  extraInternal=Z(n)
  faces=Array(cells.length)
  points.forEach(({id,B,g0,area,obstacle,group,face,point,normal,axes,tangents},i)=>{
   const v=lambda[width*i],gap=g0+dot(B,u),pressure=v/area
   check(Number.isFinite(pressure)&&pressure>=0&&Number.isFinite(gap),'Nonfinite force or gap.')
   const friction=[0,0,0],slip=[0,0,0]
   let status=v>0?'closed':'open'
   if(mu){
    for(let d=0;d<2;d++){
     const l=lambda[width*i+d+1],tr=tangents[d],ds=dot(tr,motion)
     for(const [k,a] of tr)extraInternal[k]-=a*l
     axes[d].forEach((a,k)=>{friction[k]+=l*a;slip[k]+=ds*a})
    }
    friction.forEach((v,k)=>netFriction[k]+=v)
    const mag=Math.hypot(...friction),dist=Math.hypot(...slip),limit=mu*v
    const loss=-friction.reduce((s,x,j)=>s+x*slip[j],0)
    check(mag<=limit*(1+1e-10)+1e-12,'Friction cone violated.')
    // Maximum dissipation at finite slip is limit*dist. Check the
    // actual motion after expanding all compliance columns.
    check(limit*dist-loss<=limit*(4*tol+1e-9*dist)+1e-12,'Tangential work or slip direction check failed.')
    maxShear=Math.max(maxShear,mag/area)
    if(v>0&&dist>tol){status='slip';slidingArea+=area;frictionWork+=Math.max(0,loss)}
    else if(v>0){status='stick';stickingArea+=area}
   }
   const reaction=normal.map((x,k)=>x*v+friction[k])
   let patch=patches.get(face)
   if(!patch){patch={face,force:0,area:0};patches.set(face,patch)}
   patch.force+=v;patch.area+=area
   if(v>0)activeArea+=area
   gapError=Math.max(gapError,v>0?Math.abs(gap):-gap)
   maxPenetration=Math.max(maxPenetration,-gap)
   maxPressure=Math.max(maxPressure,pressure)
   for(const [k,a] of B)extraInternal[k]-=a*v
   reaction.forEach((v,k)=>total[k]+=v)
   ;(faces[id]??=[]).push({obstacle,group,face,point,normal,area,gap,pressure,reaction,friction,slip,status})
  })
  check(gapError<=tol,'Complementarity check failed at step '+(j+1)+' ('+gapError+' mm).')
  const ku=apply(K,u)
  const defect=ku.map((v,i)=>v-b[i]+extraInternal[i]-lastF[i])
  const maxabs=a=>a.reduce((s,x)=>Math.max(s,Math.abs(x)),0)
  const residual=maxabs(restrict(defect))
  check(residual<1e-7*Math.max(1,maxabs(ku),maxabs(lastF),maxabs(b),maxabs(extraInternal)),
       'Mechanical equilibrium failed at step '+(j+1)+'.')
  frames.push({U:expand(u),R:expand(defect.map((v,i)=>mask[i]?v:0)),factor,supportFactor,residual,iterations,
   contact:{gapError,maxPenetration,maxPressure,activeArea,slidingArea,stickingArea,maxShear,frictionWork,
    friction:netFriction,reaction:total,candidates:active.length/width,
    faceMean:[...patches.values()].map(q=>({face:q.face,value:q.force/q.area}))}})
  previous=u
 }
 solver.dispose?.()
 return {u,lastF,info:solver.info,extraInternal,faces,steps:{frames,method:'hard',tolerance:tol}}
}
if(typeof module!=='undefined')module.exports=solveHardContact
else globalThis.solveHardContact=solveHardContact
})()
