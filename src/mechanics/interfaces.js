// Scalar, fixed-axis interfaces. Positive extension opens the interface.
;(()=>{
'use strict'
const members=typeof module!=='undefined'?require('../solver/structural'):globalThis.Structures
function check(ok,message){
 if(!ok)throw Error('Interface: '+message)
}
function interfaceKernel(name,X,pr){
 check(name==='Spring2'||name==='Ground1','requires Spring2 or Ground1.')
 check(X.length===members[name].nodes,'wrong number of nodes.')
 const {k:K,interface:law}=pr
 check(Number.isFinite(K)&&K>0,'k must be positive and finite.')
 check(law&&typeof law==='object'&&!Array.isArray(law),'expected an object.')
 const {kind,clearance,onset,failure}=law
 check(['gap','cable','cohesive'].includes(kind),'unknown kind.')
 const allowed=kind==='gap'?['clearance']:kind==='cohesive'?['onset','failure']:[]
 for(const key of Object.keys(law))
  check(key==='kind'||allowed.includes(key),'unsupported '+kind+' field '+key)
 if(kind==='gap')check(Number.isFinite(clearance)&&clearance>=0,'gap requires clearance >= 0.')
 if(kind==='cohesive')check(Number.isFinite(onset)&&Number.isFinite(failure)&&onset>0&&failure>onset&&
  Number.isFinite(K*onset/(failure-onset))&&Number.isFinite(.5*K*onset*failure),
  'cohesive requires finite 0 < onset < failure and finite slope and fracture work.')
 if('dir' in pr)check(Array.isArray(pr.dir)&&pr.dir.length===3&&pr.dir.every(Number.isFinite)&&
  Math.hypot(...pr.dir)>0,'dir must be a nonzero 3D vector.')
 // Share the linear spring geometry checks and its orientation for coincident nodes.
 const {axes,b}=members[name].make(X,pr)
 // Opening follows the node order. An opposite dir would be ignored.
 if(name==='Spring2'&&pr.dir)check(pr.dir.reduce((s,v,i)=>s+v*axes[0][i],0)>0,
  'dir opposes the first-to-second node axis. Swap the nodes or reverse dir.')
 const x=axes[0],a=Float64Array.from(name==='Spring2'?[...x.map(v=>-v),...x]:x)
 const n=a.length
 function stiffness(t){
  const k=new Float64Array(n*n)
  for(let i=0;i<n;i++)for(let j=i;j<n;j++)k[i*n+j]=k[j*n+i]=t*a[i]*a[j]
  return k
 }
 function response(u,old){
  check(u.length===n&&u.every(Number.isFinite),'invalid displacement.')
  const extension=a.reduce((sum,c,i)=>sum+c*u[i],0)
  const result={extension}
  let elastic=extension,secant=K,tangent=K,dissipation=0,history=[]
  if(kind==='cohesive'){
   check(old==null||Array.isArray(old)&&old.length===1&&Number.isFinite(old[0])&&old[0]>=0,
    'invalid maximum opening history.')
   const previous=old?.[0]??0,peak=Math.max(previous,extension)
   history=[peak]
   // Between onset and failure, the loading envelope joins (onset,K*onset)
   // to (failure,0). Unloading is a straight line back to the origin.
   const fraction=Math.min(1,Math.max(0,(peak-onset)/(failure-onset)))
   const retained=peak<=onset?1:peak>=failure?0:(onset/peak)*((failure-peak)/(failure-onset))
   result.damage=1-retained
   result.maxOpening=peak
   // Area under the envelope less recoverable triangular work at peak.
   dissipation=.5*K*onset*failure*fraction
   if(extension>0){
    secant=K*retained
    tangent=extension>previous&&extension>onset&&extension<failure?-K*onset/(failure-onset):secant
   }
  }else{
   check(old==null||Array.isArray(old)&&old.length===0,'unexpected history.')
   if(kind==='gap'){
    result.gap=extension+clearance
    elastic=Math.min(0,result.gap)
    result.active=result.gap<=0
   }else{
    elastic=Math.max(0,extension)
    result.active=extension>=0
   }
   if(!result.active)tangent=0
  }
  result.force=secant*elastic
  const energy=.5*result.force*elastic
  check([extension,result.force,energy,dissipation,tangent].every(Number.isFinite),'non-finite response.')
  return {force:a.map(v=>v*result.force),k:stiffness(tangent),history,
   output:{energy,samples:[],resultants:[result],axes,dissipation}}
 }
 return {k:stiffness(kind==='gap'&&clearance>0?0:K),b,axes,response}
}
if(typeof module!=='undefined')module.exports=interfaceKernel
else globalThis.interfaceKernel=interfaceKernel
})()
