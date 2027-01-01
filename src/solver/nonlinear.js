// Quasistatic continuation. Only accepted substeps advance material history.
;(()=>{
'use strict'
function check(ok,message){
 if(!ok)throw Error('Nonlinear steps: '+message)
}
function fields(obj,allowed,name){
 check(obj&&typeof obj==='object'&&!Array.isArray(obj),name+' must be an object.')
 for(const key of Object.keys(obj))check(allowed.includes(key),'unsupported '+name+' field '+key)
}
function vector(a,size){
 if(!Array.isArray(a)||a.length!==size)return false
 for(const x of a)if(!Number.isFinite(x))return false
 return true
}
// Stable across JSON round trips and key reordering. This checksum catches
// accidental edits to checkpoints, it is not authentication.
function checksum(obj){
 const s=JSON.stringify(obj,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?
  Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x)
 let a=2166136261,b=5381
 for(let i=0;i<s.length;i++){
  const c=s.charCodeAt(i)
  a=Math.imul(a^c,16777619)
  b=Math.imul(b,33)^c
 }
 return (a>>>0).toString(16)+'-'+(b>>>0).toString(16)
}
function solveNonlinear(ctx,onFrame){
 const {m,n,cells,d,f,fixed,build,index,expand,T,restrict}=ctx
 check(!m.transient,'transient analysis is unsupported.')
 const constrained=T?.constrained||fixed
 // Reconstruct dependent components from independent global DOFs at each
 // trial. This keeps the affine part exact across cutbacks and restarts.
 const free=new Uint32Array(T?.count||0)
 if(T){
  const pivots=new Set(T.dependent)
  for(let i=0;i<n;i++)if(!fixed[i]&&!pivots.has(i))free[T.rows[i][0][0]]=i
 }
 function impose(v,s){
  if(T)for(const i of T.dependent){
   let x=s*T.offset[i]
   for(const [j,w] of T.rows[i])x+=w*v[free[j]]
   v[i]=x
  }
  return v
 }
 const {steps:p,...model}=m
 const validate=typeof module!=='undefined'?require('../project/contract'):globalThis.validateElementModel
 validate.history(m)
 const {factors,supportFactors=factors,maxIterations=30,maxCuts=8}=p
 const cost=cells.reduce((s,c)=>s+c.h.length**2,0)
 check(factors.length*index.length<=200000&&cost*factors.length<=1e8,'history too large.')
 const identity=checksum({version:1,model,maxIterations,maxCuts})
 const frames=[],zero=new Float64Array(n)
 let evaluations=0,peak=0,history=cells.map(()=>null),u=zero,factor=0,supportFactor=0,last,info
 let previousLoad=zero
 function evaluate(v,load){
  check(++evaluations<=100000&&evaluations*cost<=5e8,'work limit exceeded.')
  check(v.every(Number.isFinite),'non-finite displacements.')
  const internal=new Float64Array(n),mats=[],states=[]
  const allowance=new Float64Array(n)
  let scale=0,norm=0,roundoff=0
  cells.forEach(({h,local},c)=>{
   // A response always starts from a private copy of the last commit.
   const state=local.response?local.response(Float64Array.from(h,i=>v[i]),history[c]?.slice()??null):null
   const k=state?state.k:local.k
   if(local.response){
    check(state&&k.length===h.length**2&&k.every(Number.isFinite)&&state.force.length===h.length&&
     vector(state.history,history[c]?.length??state.history?.length)&&Number.isFinite(state.output.energy),
     'invalid response in element '+(c+1))
   }
   mats.push(k)
   states.push(state)
   for(let i=0;i<h.length;i++){
    // A rigid translation before contact can have zero external and
    // internal forces despite nonzero K*u summands.
    let magnitude=0
    for(let j=0;j<h.length;j++)magnitude+=Math.abs(k[i*h.length+j]*v[h[j]])
    roundoff=Math.max(roundoff,64*Number.EPSILON*magnitude)
    let x=state?state.force[i]:-(local.b?.[i]??0)
    if(!state)for(let j=0;j<h.length;j++)x+=k[i*h.length+j]*v[h[j]]
    internal[h[i]]+=x
    allowance[h[i]]+=1e-10*Math.abs(x)+64*Number.EPSILON*magnitude
    scale=Math.max(scale,Math.abs(x))
   }
  })
  const residual=internal.map((x,i)=>{
   const r=load[i]-x
   check(Number.isFinite(r),'non-finite residual.')
   if(fixed[i])return 0
   if(!T)norm=Math.max(norm,Math.abs(r))
   scale=Math.max(scale,Math.abs(load[i]))
   return r
  })
  const reduced=T?restrict(residual):residual
  if(T)for(const x of reduced)norm=Math.max(norm,Math.abs(x))
  check(Number.isFinite(norm)&&Number.isFinite(roundoff),'unrepresentable residual or tangent scale.')
  // The global tolerance includes reactions and the previous peak. Neither
  // may mask a missed load on an independent, much softer equation.
  let ok=norm<=1e-10*scale+1e-12*peak+roundoff
  if(ok&&norm>0){
   const limits=T?new Float64Array(T.count):allowance
   for(let i=0;i<n;i++){
    allowance[i]+=1e-10*Math.abs(load[i])
    if(T)for(const [j,w] of T.rows[i])limits[j]+=Math.abs(w)*allowance[i]
   }
   const applied=T?restrict(load):load
   const prior=T?restrict(previousLoad):previousLoad
   for(let j=0;j<reduced.length;j++){
    // A just-unloaded equation still needs a correction. Its old force
    // supplies an absolute floor only for the return to zero.
    if(applied[j]===0&&prior[j]===0)continue
    const floor=applied[j]===0?1e-12*Math.abs(prior[j]):0
    if(Math.abs(reduced[j])>limits[j]+floor){ok=false;break}
   }
  }
  return {v,load,internal,residual,norm,scale,mats,states,ok}
 }
 if('restart' in p){
  const r=p.restart
  fields(r,['identity','u','history','factor','supportFactor','load','peak','checksum'],'restart')
  const {checksum:stamp,...data}=r
  check(r.identity===identity,'restart model or solver settings changed.')
  check(vector(r.u,n)&&[r.factor,r.supportFactor,r.peak].every(Number.isFinite)&&r.peak>=0&&
   Array.isArray(r.history)&&r.history.length===cells.length&&cells.every(({local},i)=>
    local.response?vector(r.history[i],r.history[i]?.length):r.history[i]===null),'invalid restart state.')
  check(checksum(data)===stamp,'restart checksum mismatch.')
  u=Float64Array.from(r.u)
  history=r.history
  factor=r.factor
  supportFactor=r.supportFactor
  peak=r.peak
  check(u.every((x,i)=>!fixed[i]||x===d[i]*supportFactor),'restart violates prescriptions.')
  if(T){
   const expected=impose(u.slice(),supportFactor)
   check(T.dependent.every(i=>u[i]===expected[i]),'restart violates equations.')
  }
  if('load' in r)check(vector(r.load,n),'invalid restart loads.')
  previousLoad=r.load?Float64Array.from(r.load):f.map(x=>factor*x)
  const q=evaluate(u,previousLoad)
  check(q.ok,'restart violates equilibrium.')
  build(q.mats)
 }
 function attempt(load,s,stats){
  let q=evaluate(impose(u.map((x,i)=>fixed[i]?s*d[i]:x),s),load)
  for(let j=0;;j++){
   // Factor even at equilibrium to detect unloaded mechanisms.
   const solver=build(q.mats)
   if(q.ok){
    info=solver.info
    return q
   }
   check(j<maxIterations,'Newton iteration limit reached.')
   stats.iterations++
   const du=solver.solve(q.residual,zero,0)
   let error
   for(let t=1;;t*=.5){
    // Large trial updates can leave the constitutive domain (e.g. det F <= 0).
    let trial
    try{trial=evaluate(impose(q.v.map((x,i)=>fixed[i]?x:x+t*du[i]),s),load)}
    catch(e){error=e}
    if(trial&&(trial.norm<=(1-1e-4*t)*q.norm||trial.ok)){
     q=trial
     break
    }
    if(t<=2**-16)throw error||Error('Newton line search failed.')
    stats.backtracks++
   }
  }
 }
 for(let j=0;j<factors.length;j++){
  const stats={iterations:0,cuts:0,substeps:0,backtracks:0}
  function advance(a,s,load,depth){
   let q
   try{q=attempt(load,s,stats)}
   catch(e){
    if(depth>=maxCuts||evaluations>=100000||evaluations*cost>=5e8||
       supportFactor===s&&load.every((x,i)=>x===previousLoad[i]))
     throw Error('Nonlinear step '+(j+1)+' at factor '+a+' failed after '+stats.cuts+' cutbacks. '+e.message)
    stats.cuts++
    advance(factor/2+a/2,supportFactor/2+s/2,load.map((x,i)=>previousLoad[i]/2+x/2),depth+1)
    advance(a,s,load,depth+1)
    return
   }
   stats.substeps++
   u=q.v
   history=q.states.map(state=>state?.history??null)
   peak=Math.max(peak,q.scale)
   factor=a
   supportFactor=s
   previousLoad=load
   last=q
  }
  advance(factors[j],supportFactors[j],ctx.loadAt?ctx.loadAt(j):f.map(v=>v*factors[j]),0)
  const R=last.internal.map((x,i)=>constrained[i]?x-last.load[i]:0)
  frames.push({U:expand(u),R:expand(R),factor,supportFactor,residual:last.norm,...stats})
  // Read only converged outputs, without retaining all quadrature data.
  onFrame?.(frames.at(-1),last.states.map(state=>state?.output))
 }
 const checkpoint={identity,u:Array.from(u),history,factor,supportFactor,peak}
 if(ctx.loadAt)checkpoint.load=Array.from(previousLoad)
 checkpoint.checksum=checksum(checkpoint)
 return {u,info,lastF:last.load,cellStates:last.states,steps:{frames,checkpoint}}
}
if(typeof module!=='undefined')module.exports=solveNonlinear
else globalThis.solveNonlinear=solveNonlinear
})()

