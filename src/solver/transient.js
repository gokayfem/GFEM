// Implicit Newmark average acceleration, gamma=1/2, beta_N=1/4.
// alpha and beta below are Rayleigh coefficients C=alpha M+beta K.
;(()=>{
'use strict'
function dot(x,y){
 let s=0
 for(let i=0;i<x.length;i++)s+=x[i]*y[i]
 return s
}
function check(ok,message){
 if(!ok)throw Error('Transient: '+message)
}
// Shared with Model Check. Build only the initial kinematics, without
// evaluating a constitutive response, factoring matrices or advancing time.
function initialize(ctx){
 const {m,n,cells,fixed,d,index,T}=ctx
 const p=m.transient
 const constrained=T?.constrained||fixed
 const free=new Uint32Array(T?.count||0)
 if(T){
  const pivots=new Set(T.dependent)
  for(let i=0;i<n;i++)if(!fixed[i]&&!pivots.has(i))free[T.rows[i][0][0]]=i
 }
 function verify(vec,scale,label){
  if(!T)return
  for(let i=0;i<n;i++)if(constrained[i]){
   let target=scale*T.offset[i],size=Math.abs(target)
   for(const [j,w] of T.rows[i]){
    const term=w*vec[free[j]]
    target+=term
    size+=Math.abs(term)
   }
   check(Math.abs(vec[i]-target)<=1e-10*Math.max(1,size),label+' violates constraints at DOF '+i)
   vec[i]=target
  }
 }
 const validate=typeof module!=='undefined'?require('../project/contract'):globalThis.validateElementModel
 validate.history(m)
 const {dt,factors}=p
 const count=factors.length
 check(count*index.length<=200000&&count*cells.reduce((s,c)=>s+c.local.k.length,0)<=1e8,'history too large. Reduce frame count or mesh size.')
 const {supportFactors:s=Array(count).fill(1)}=p
 // Use the first three samples to initialize smooth prescribed motion.
 // A hold over the first interval starts from rest, so that a later
 // change cannot extrapolate to motion in the opposite direction.
 // An explicit initial rate fixes the acceleration over that interval.
 const given='supportRate' in p
 const curvature=given?2*(s[1]-s[0]-p.supportRate*dt):count>2&&s[1]!==s[0]?s[2]-2*s[1]+s[0]:0
 function initial(key,scale){
  const vec=T?T.offset.map(x=>scale*x):d.map((x,i)=>fixed[i]?scale*x:0)
  if(!(key in p))return vec
  const rows=p[key]
  check(Array.isArray(rows)&&rows.length===index.length,key+' needs a row for every node.')
  index.forEach((ids,j)=>{
   const r=rows[j]
   check(Array.isArray(r)&&r.length===6,key+' needs six components per node.')
   ids.forEach((i,k)=>{
    const x=r[k]
    check(Number.isFinite(x)&&(i>=0||x===0),'invalid or inactive '+key+' component at node '+j)
    if(i<0)return
    if(fixed[i]&&key==='displacement')check(x===vec[i],'initial displacement conflicts with support at node '+j)
    if(fixed[i]&&key==='velocity'){
     check(Math.abs(x-vec[i])<=1e-10*Math.max(1,Math.abs(vec[i])),
      'initial velocity conflicts with support at node '+j)
     return
    }
    vec[i]=x
   })
  })
  return vec
 }
 const speed=given?p.supportRate:(s[1]-s[0]-.5*curvature)/dt,accel=curvature/(dt*dt)
 check(Number.isFinite(speed)&&Number.isFinite(accel),'non-finite initial support rate or acceleration.')
 const u=initial('displacement',s[0]),v=initial('velocity',speed)
 verify(u,s[0],'initial displacement')
 verify(v,speed,'initial velocity')
 check(u.every(Number.isFinite)&&v.every(Number.isFinite),'non-finite initial displacement or velocity.')
 return {u,v,speed,accel,s,curvature,constrained,verify}
}
function solveTransient(ctx){
 const {m,n,cells,fixed,d,b,f,mass,apply,build,expand,T,restrict}=ctx
 const initial=initialize(ctx)
 const {s,curvature,constrained,verify}=initial
 let {u,v,speed,accel}=initial
 const {dt,factors,alpha=0,beta=0}=m.transient,h=dt/2,count=factors.length
 function normFree(r){
  let norm=0
  const values=T?restrict(r):r
  for(let i=0;i<values.length;i++)norm=Math.max(norm,Math.abs(values[i]))
  return norm
 }
 const nonlinear=cells.some(c=>c.local.response)
 // A trial's forces are consumed before the next evaluation. Committed
 // histories, element inputs and the frozen initial tangent stay separate.
 const forces=nonlinear?new Float64Array(n):null
 const cost=cells.reduce((sum,c)=>sum+c.local.k.length,0)
 let evaluations=0,cellStates
 function evaluate(x){
  check(++evaluations<=100000&&evaluations*cost<=5e8,'nonlinear work limit exceeded.')
  const ku=forces.fill(0),states=[],tangent=[]
  let strain=0,loss=0
  cells.forEach(({local,h:ids},c)=>{
   const y=new Float64Array(ids.length)
   for(let i=0;i<ids.length;i++)y[i]=x[ids[i]]
   const old=cellStates?.[c]?.history
   const q=local.response?local.response(y,old?.slice()??null):null
   states.push(q)
   tangent.push(q?q.k:local.k)
   if(local.response){
    check(q&&q.k.length===ids.length**2&&q.k.every(Number.isFinite)&&
     q.force.length===ids.length&&q.force.every(Number.isFinite)&&Array.isArray(q.history)&&
     (!old||old.length===q.history.length)&&q.history.every(Number.isFinite)&&
     Number.isFinite(q.output.energy)&&Number.isFinite(q.output.dissipation??0),'invalid response in element '+(c+1))
    strain+=q.output.energy
    loss+=q.output.dissipation??0
   }
   for(let i=0;i<ids.length;i++){
    // Response forces already include eigenstrain. Move it to the
    // equivalent load side, consistently with the linear energy ledger.
    if(q){
     const b0=local.b?.[i]??0
     ku[ids[i]]+=q.force[i]+b0
     strain+=b0*y[i]
    }else{
     let z=0
     for(let j=0;j<ids.length;j++)z+=local.k[i*ids.length+j]*y[j]
     ku[ids[i]]+=z
     strain+=.5*z*y[i]
    }
   }
  })
  return {ku,states,tangent,strain,loss}
 }
 let response=nonlinear?evaluate(u):null
 const initialLoss=response?.loss??0
 // Freeze Rayleigh damping at the initial tangent.
 const K=response?.tangent??cells.map(c=>c.local.k)
 const C=K.map((k,c)=>k.map((x,i)=>(beta+(cells[c].pr?.viscosity??0)/(cells[c].pr?.k??1000))*x+alpha*(mass[c]?.[i]??0)))
 const effective=mats=>mats.map((k,c)=>k.map((x,i)=>(mass[c]?.[i]??0)+h*C[c][i]+h*h*x))
 const scaled=ctx.loadAt?null:new Float64Array(n)
 function applied(j){
  if(ctx.loadAt)return ctx.loadAt(j)
  for(let i=0;i<n;i++)scaled[i]=f[i]*factors[j]
  return scaled
 }
 let lastF=applied(0)
 const right=new Float64Array(n)
 const rhs=(x,y)=>{
  const kx=response?.ku??apply(K,x),cy=apply(C,y)
  for(let i=0;i<n;i++)right[i]=lastF[i]+b[i]-kx[i]-cy[i]
  return right
 }
 let a
 try{
  a=build(mass).solve(rhs(u,v),d.map(x=>x*curvature/(dt*dt)),accel)
 }catch(e){
  throw Error('Transient requires positive definite mass on all free DOFs. '+e.message)
 }
 let solver=build(effective(K))
 const frames=[],zero=new Float64Array(n)
 const up=new Float64Array(n),vp=new Float64Array(n),prescribed=new Float64Array(n)
 const extraInternal=new Float64Array(n),prevLoad=new Float64Array(n),balance=new Float64Array(n)
 // Element size for the absolute roundoff of solid constitutive laws.
 const reach=cells.map(({ns,local})=>{
  if(!nonlinear||!local.response||!local.volume||!ns||!ctx.X)return 0
  const o=ctx.X[ns[0]]
  let size=0
  for(const i of ns)size=Math.max(size,Math.hypot(...ctx.X[i].map((x,j)=>x-o[j])))
  return size
 })
 // Worst ratio of residual to local allowance on soft equations. Each
 // element lends its largest force to all of its equations.
 function imbalance({x,y,acc,q,r,ma,cv,norm,tolerance}){
  if(!norm)return 0
  const own=new Float64Array(n),near=new Float64Array(n),noise=new Float64Array(n)
  for(let i=0;i<n;i++)near[i]=own[i]=Math.abs(lastF[i])+Math.abs(b[i])+Math.abs(ma[i])+Math.abs(cv[i])
  cells.forEach(({h:ids,local},c)=>{
   const k=q.tangent[c],state=q.states[c],M=mass[c],D=C[c],size=ids.length,row=new Float64Array(size)
   let top=0,stiff=0
   for(let i=0;i<size;i++){
    let f=state?state.force[i]+(local.b?.[i]??0):0,sum=0
    for(let j=0;j<size;j++){
     const e=i*size+j,g=ids[j],term=k[e]*x[g]
     sum+=Math.abs(term)+Math.abs((M?.[e]??0)*acc[g])+Math.abs(D[e]*y[g])
     if(!state)f+=term
    }
    row[i]=Math.abs(f)
    top=Math.max(top,row[i],sum)
    stiff=Math.max(stiff,Math.abs(k[i*size+i]))
   }
   const floor=256*Number.EPSILON*(top+stiff*reach[c]+(local.gapScale??0))
   for(let i=0;i<size;i++){
    own[ids[i]]+=row[i]
    near[ids[i]]=Math.max(near[ids[i]],top)
    noise[ids[i]]+=floor
   }
  })
  const reduced=T?restrict(r):r,limit=new Float64Array(reduced.length),level=new Float64Array(reduced.length)
  for(let i=0;i<n;i++){
   const a=1e-10*own[i]+noise[i]
   if(T)for(const [j,w] of T.rows[i]){
    limit[j]+=Math.abs(w)*a
    level[j]=Math.max(level[j],Math.abs(w)*near[i])
   }else if(!fixed[i]){limit[i]=a;level[i]=near[i]}
  }
  let worst=0
  for(let j=0;j<reduced.length;j++){
   // Above this level the global test already resolves the equation to 1e-7.
   if(1e-7*level[j]>=tolerance||!reduced[j])continue
   worst=Math.max(worst,Math.abs(reduced[j])/Math.max(limit[j],Number.MIN_VALUE))
  }
  return worst
 }
 let prevDamping,initialEnergy
 let work=0,dampingLoss=0,maxEnergyResidual=0,maxRelativeEnergyResidual=0
 for(let j=0;j<count;j++){
  const old=u
  let iterations=0
  if(j){
   lastF=applied(j)
   // Solve for a directly to avoid subtracting nearly equal free
   // displacements. Elimination includes M_fc, C_fc and K_fc.
   for(let i=0;i<n;i++){
    vp[i]=v[i]+h*a[i]
    up[i]=u[i]+h*(v[i]+vp[i])
   }
   // Apply the same Newmark recurrence to the scalar affine offset.
   if(T){
    const predictor=speed+h*accel
    accel=((s[j]-s[j-1])-h*(speed+predictor))/(h*h)
    speed=predictor+h*accel
   }
   for(let i=0;i<n;i++)prescribed[i]=T?T.offset[i]*accel:
    fixed[i]?((s[j]-s[j-1])*d[i]-h*(v[i]+vp[i]))/(h*h):0
   if(!nonlinear){
    a=solver.solve(rhs(up,vp),prescribed,accel)
    u=new Float64Array(n)
    v=new Float64Array(n)
    for(let i=0;i<n;i++){
     u[i]=fixed[i]?d[i]*s[j]:up[i]+h*h*a[i]
     v[i]=vp[i]+h*a[i]
    }
   }else{
    // Newton unknown is acceleration. Every trial reads the same
    // committed history, including trials rejected by backtracking.
    function trial(acc){
     const x=new Float64Array(n),y=new Float64Array(n)
     for(let i=0;i<n;i++){
      x[i]=fixed[i]?d[i]*s[j]:up[i]+h*h*acc[i]
      y[i]=vp[i]+h*acc[i]
     }
     const q=evaluate(x),ma=apply(mass,acc),cv=apply(C,y)
     let scale=0
     const r=right
     for(let i=0;i<n;i++){
      if(fixed[i]){r[i]=0;continue}
      const load=lastF[i]
      r[i]=load+b[i]-q.ku[i]-ma[i]-cv[i]
      scale=Math.max(scale,Math.abs(load),Math.abs(b[i]),Math.abs(q.ku[i]),Math.abs(ma[i]),Math.abs(cv[i]))
     }
     const norm=normFree(r)
     check(Number.isFinite(norm),'invalid residual at frame '+j)
     return {x,y,acc,q,r,ma,cv,norm,tolerance:1e-10*scale+1e-13,ok:norm<=1e-10*scale+1e-13}
    }
    let t=trial(prescribed)
    while(!t.ok){
     check(++iterations<=30,'Newton iteration limit at frame '+j+'. Reduce dt.')
     solver=build(effective(t.q.tangent))
     const da=solver.solve(t.r,zero,0)
     for(let step=1;;step*=.5){
      let next,error
      try{next=trial(t.acc.map((z,i)=>z+step*da[i]))}catch(e){error=e}
      if(next&&(next.ok||next.norm<(1-1e-4*step)*t.norm)){
       t=next
       break
      }
      if(step<=2**-16)throw error||Error('Transient: Newton line search failed at frame '+j+'. Reduce dt.')
     }
    }
    // Refine equations far softer than the global scale. A stalled
    // refinement keeps the best state that met the global test.
    let worst=imbalance(t)
    for(let k=0;worst>1&&k<30;k++){
     let next
     try{
      const corrector=build(effective(t.q.tangent)),da=corrector.solve(t.r,zero,0)
      for(let step=1;step>=1/64;step*=.5){
       let c
       try{c=trial(t.acc.map((z,i)=>z+step*da[i]))}catch{continue}
       if(!c.ok)continue
       const ratio=imbalance(c)
       if(ratio<=1||ratio<.9*worst){next=c;worst=ratio;break}
      }
      if(next)solver=corrector
     }catch{next=null}
     // Trials share force buffers. Restore the retained state.
     if(!next){t=trial(t.acc);break}
     t=next
     iterations++
    }
    u=t.x;v=t.y;a=t.acc===prescribed?prescribed.slice():t.acc;response=t.q
   }
  }
  verify(u,s[j],'displacement at frame '+j)
  verify(v,speed,'velocity at frame '+j)
  verify(a,accel,'acceleration at frame '+j)
  const ku=response?.ku??apply(K,u),cv=apply(C,v)
  const ma=apply(mass,a),R=new Float64Array(n)
  let forceScale=1,finite=true
  for(let i=0;i<n;i++){
   extraInternal[i]=ma[i]+cv[i]
   const error=ku[i]+extraInternal[i]-b[i]-lastF[i]
   if(constrained[i])R[i]=error
   balance[i]=fixed[i]?0:error
   if(!Number.isFinite(a[i])||!Number.isFinite(v[i])||!Number.isFinite(u[i])||
      !Number.isFinite(R[i])||!Number.isFinite(lastF[i])||!Number.isFinite(extraInternal[i]))finite=false
   forceScale=Math.max(forceScale,Math.abs(ku[i]),Math.abs(extraInternal[i]),Math.abs(b[i]),Math.abs(lastF[i]))
  }
  const residual=normFree(balance)
  check(residual<=1e-7*forceScale,'equilibrium check failed at frame '+j)
  const kinetic=.5*dot(v,apply(mass,v)),strain=response?.strain??.5*dot(u,ku)
  // Constant eigenstrain is treated as a constant equivalent load.
  // Integrate prescribed-support reactions along with applied loads.
  if(!j)initialEnergy=kinetic+strain
  for(let i=0;i<n;i++){
   const load=lastF[i]+b[i]+R[i]
   if(j){
    const dx=.5*(u[i]-old[i])
    work+=dx*(prevLoad[i]+load)
    dampingLoss+=dx*(prevDamping[i]+cv[i])
   }
   prevLoad[i]=load
  }
  const materialLoss=(response?.loss??0)-initialLoss,dissipated=dampingLoss+materialLoss
  const energyResidual=kinetic+strain-initialEnergy+dissipated-work
  const scale=Math.max(Math.abs(initialEnergy),Math.abs(kinetic)+Math.abs(strain),Math.abs(work),Math.abs(dissipated))
  const relative=scale?Math.abs(energyResidual)/scale:0
  check(finite&&Number.isFinite(energyResidual)&&Number.isFinite(relative),'non-finite result at frame '+j)
  maxEnergyResidual=Math.max(maxEnergyResidual,Math.abs(energyResidual))
  maxRelativeEnergyResidual=Math.max(maxRelativeEnergyResidual,relative)
  if(response)cellStates=response.states
  frames.push({residual,time:j*dt,U:expand(u),V:expand(v),A:expand(a),R:expand(R),kinetic,strain,work,dissipated,energyResidual,
   ...(nonlinear?{iterations,materialLoss,dampingLoss}:{})})
  prevDamping=cv
 }
 solver.dispose?.()
 return {u,lastF,extraInternal,info:solver.info,...(nonlinear?{cellStates}:{}),transient:{dt,alpha,beta,frames,maxEnergyResidual,maxRelativeEnergyResidual}}
}
solveTransient.initialize=initialize
if(typeof module!=='undefined')module.exports=solveTransient
else globalThis.solveTransient=solveTransient
})()
