;(()=>{
'use strict'
function check(ok,message){
 if(!ok)throw Error('loadFactors: '+message)
}
// Remove only independently driven loads from the common vector. Gravity
// and any loads marked null keep their original common multiplier.
function createLoadPath({m,n,f},patterns){
 const {factors,loadFactors:paths}=m.steps??m.transient
 check(Array.isArray(factors)&&factors.length>0&&factors.length<=10001,'invalid common history.')
 for(const v of factors)check(Number.isFinite(v),'non-finite common factor.')
 const count=factors.length,base=Float64Array.from(f),independent=[]
 check(base.length===n&&base.every(Number.isFinite),'invalid assembled load.')
 if(paths!==undefined){
  check(Array.isArray(paths)&&paths.length===(m.loads?.length??0),'expected one entry per applied load.')
  check(!paths.length||(Array.isArray(patterns)&&patterns.length===paths.length),'missing load patterns.')
  let samples=0,entries=0
  for(let k=0;k<paths.length;k++){
   const path=paths[k]
   if(path===null)continue
   check(Array.isArray(path)&&path.length===count,'load '+k+' needs one multiplier per frame or null.')
   check((samples+=count)<=1000000,'too many history samples.')
   for(const v of path)check(Number.isFinite(v),'non-finite multiplier for load '+k+'.')
   const pattern=patterns[k]
   check(Array.isArray(pattern),'missing pattern for load '+k+'.')
   entries+=pattern.length
   check(entries<=1000000&&entries*count<=1e8,'load history work limit exceeded.')
   for(const pair of pattern){
    check(Array.isArray(pair)&&pair.length===2,'invalid load pattern entry.')
    const [i,x]=pair
    check(Number.isInteger(i)&&i>=0&&i<n&&Number.isFinite(x),'invalid load component.')
    base[i]-=x
   }
   independent.push({pattern,path})
  }
 }
 return function loadAt(j){
  check(Number.isInteger(j)&&j>=0&&j<count,'frame out of range.')
  const load=base.map(x=>x*factors[j])
  for(const {pattern,path} of independent){
   const scale=path[j]
   for(const [i,x] of pattern)load[i]+=scale*x
  }
  check(load.every(Number.isFinite),'non-finite load at frame '+j+'.')
  return load
 }
}
if(typeof module!=='undefined')module.exports=createLoadPath
else globalThis.createLoadPath=createLoadPath
})()
