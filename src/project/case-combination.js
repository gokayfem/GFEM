// Snapshot of captured force systems. Geometry, constraints and eigenstrains
// remain properties of the same part and are never factored.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const P=node?require('./project'):globalThis.GFEMProject
const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
function check(ok,why){if(!ok)throw Error('Load combination: '+why)}
function reason({study,model}){
 if(study.kind!=='structural'||model.transient||model.steps||model.modal||model.contact||model.obstacles)
  return 'Use a linear static structural study without contact.'
 if(study.temperature!=null||study.material!=null)return 'Use a structural study without linked material or temperature sources.'
 const nonlinear=p=>p&&(p.plastic||p.hyperelastic||p.interface||p.viscosity)
 if(nonlinear(model.props)||Object.values(model.materials||{}).some(nonlinear)||model.elements.some(e=>nonlinear(e.props)))
  return 'Linear elastic materials are required.'
 return ''
}
// Ignore record order, property order and permutations of the same explicit
// node list. Keep target names, axes and prescribed values exact.
function signature(supports){
 return JSON.stringify(supports.map(q=>JSON.stringify([
  q.group??null,q.nodes?.slice().sort((a,b)=>a-b)??null,q.values,q.basis??null
 ])).sort())
}
function finite(x){
 check(Number.isFinite(x),'Scaled loads or their sum overflowed.')
 return x===0?0:x
}
function add(p,studyId,name,terms){
 const ctx=P.resolve(p,studyId),{study,part}=ctx
 const issue=reason(ctx)
 check(!issue,issue)
 check(typeof name==='string'&&name.trim(),'Enter a case name.')
 check(Array.isArray(terms)&&terms.length>=2&&terms.length<=64,'Select at least two captured cases.')
 const seen=new Set(),loads=[],weights=[],gravity=[0,0,0]
 let hasGravity=false,supports,expected
 for(const term of terms){
  check(term&&typeof term==='object'&&Object.keys(term).every(k=>k==='id'||k==='factor'),'Expected a case ID and a factor.')
  const {id,factor}=term
  check(Number.isFinite(factor),'Each selected case needs a finite scale factor.')
  check(!seen.has(id),'Each source case can appear only once.')
  const c=P.lookup(p.cases,id)
  check(c.part===part.id,'All source cases must belong to the selected part.')
  seen.add(id)
  weights.push(factor+'×#'+id)
  const key=signature(c.supports)
  if(!supports){supports=structuredClone(c.supports);expected=key}
  check(key===expected,'Supports and prescribed motions must match. Check case #'+id+'.')
  if(factor===0)continue
  const scale=x=>finite(x*factor)
  if(c.gravity){
   hasGravity=true
   c.gravity.forEach((v,i)=>gravity[i]=finite(gravity[i]+scale(v)))
  }
  for(const src of c.loads){
   const q=structuredClone(src)
   if(q.kind==='pressure')q.value=scale(q.value)
   else{
    q.vector=q.vector.map(scale)
    if(q.kind==='remote'&&q.moment)q.moment=q.moment.map(scale)
   }
   // Keep the application point and spatial multiplier unchanged.
   loads.push(q)
  }
 }
 const label=name.trim()+' ['+weights.join(', ')+']'
 check(label.length<=240,'Shorten the case name or use fewer terms. The name including factors must fit 240 characters.')
 const c={id:p.seq+1,part:part.id,name:label,loads,supports}
 if(hasGravity)c.gravity=gravity
 // Validate the candidate before committing so a rejection is atomic even
 // outside the Project editor. Preview also catches overflow in assembly.
 const candidate={...p,seq:c.id,cases:[...p.cases,c]}
 P.validate(candidate)
 const selected={...part.model,loads,supports}
 delete selected.gravity
 if(hasGravity)selected.gravity=gravity
 const preview=lib.preview(selected)
 check(preview.f.every(row=>row.every(Number.isFinite)),'Nonfinite assembled loads.')
 p.seq=c.id
 p.cases.push(c)
 study.loadcase=c.id
 return c.id
}
const api={reason,add}
if(node)module.exports=api
else globalThis.GFEMCombination=api
})()
