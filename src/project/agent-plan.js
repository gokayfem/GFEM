// Plan an all-or-nothing edit on an independent document. Never run a study.
;(()=>{
'use strict'
const get=(path,name)=>typeof module!=='undefined'?require(path):globalThis[name]
const P=get('./project','GFEMProject'),F=get('../mesh/mesh-tools','GFEMMeshTools')
const C=get('./case-combination','GFEMCombination'),R=get('./project-remesh','GFEMRemesh')
const L=get('../mechanics/elements','ElementLibrary')
const fields={
 'part.create':['geometry'],'example.add':['example'],
 'geometry.edit':['radius','innerRadius','outerRadius','axial','radial','hoop','copy'],
 'material.set':['material','E','nu','rho'],'support.add':['group','values'],
 'support.set':['index','values'],'force.add':['group','vector'],'pressure.add':['group','value'],
 'traction.add':['group','vector'],'load.set':['index','vector','value'],
 'case.capture':['name'],'study.duplicate':['name'],'case.combine':['name','terms']
}
function check(ok,msg){if(!ok)throw Error(msg)}
function plan(original,studyId,operations){
 check(Array.isArray(operations)&&operations.length>0&&operations.length<=16,'Use one to sixteen operations.')
 let project=structuredClone(original)
 const changes=[],created=new Set()
 for(const q of structuredClone(operations)){
  check(q&&typeof q.op==='string'&&Object.hasOwn(fields,q.op),'Unsupported operation.')
  const op=q.op
  check(Object.keys(q).every(k=>k==='op'||fields[op].includes(k)),'Unexpected field in '+op)
  if(op==='example.add'||op==='part.create'){
   check(created.size<3,'Create at most three parts per review.')
   if(op==='part.create'){
    const g=q.geometry
    check(g&&typeof g==='object'&&!Array.isArray(g),'Expected a mesh recipe.')
    if(g.kind==='rotor'){
     const {diameter,depth}=g
     check(Object.keys(g).every(k=>['kind','diameter','depth'].includes(k))&&
      [diameter,depth].every(v=>Number.isFinite(v)&&v>0&&v<=1e9),'Specify rotor diameter and depth in mm.')
     const rotor=structuredClone(get('../../examples/rotor.gfem.json','gfemRotor'))
     rotor.nodes=rotor.nodes.map(([x,y,z])=>[x*diameter/152,y*depth/22,z*diameter/152])
     rotor.loads=[]
     rotor.supports=[]
     rotor.notes='Scaled six-spoke rotor · Ø'+diameter+' × '+depth+' mm · Y axis. Static model without spin, contact or preload.'
     studyId=P.addModel(project,rotor,'structural')
     changes.push('Scaled rotor · Ø'+diameter+' × '+depth+' mm · Steel E 210000 MPa, ν 0.3.')
    }else{
     const m=F.create(g)
     studyId=P.addModel(project,m,'structural',{},g)
     changes.push('Recipe in mm · '+JSON.stringify(g),'Confirm placeholder materials before analysis.')
    }
   }else if(q.example==='bracket'){
    studyId=get('../studies/bracket-study','bracketProject')(project)
    changes.push('Bonded bracket · Base_Zmin fixed, +150 N on Wall_Zmax, 0.04 MPa on Wall_Xmax.')
   }else{
    check(q.example==='bore','Choose bore or bracket.')
    const {model,geometry}=F.loadedBore()
    studyId=P.addModel(project,model,'structural',{},geometry)
    changes.push('80 × 50 × 6 mm plate · Ø20 mm bore · Xmin fixed · +1000 N X on Bore. E 70000 MPa, ν 0.3.')
   }
   created.add(studyId)
   const {part,model}=P.resolve(project,studyId)
   changes.push('New part '+part.name+' · study #'+studyId+' · '+model.elements.length+' elements.')
   continue
  }
  check(studyId!=null,'Create a part or select a study first.')
  const ctx=P.resolve(project,studyId),{part,model:m,study}=ctx
  check(study.kind==='structural'&&!study.options.pressureMaps&&!C.reason(ctx),
   'Edit an unlinked linear static study without mapped pressure or contact.')
  if(op==='geometry.edit'){
   const {op:_,copy=false,...patch}=q
   check(typeof copy==='boolean'&&Object.values(patch).length&&Object.values(patch).every(Number.isFinite),'Give dimensions in mm or division counts.')
   if(copy){
    check(!part.bodyOf,'A subdivided material assignment cannot be copied for a geometry edit.')
    studyId=P.addModel(project,m,'structural',structuredClone(study.options),structuredClone(part.geometry))
    const next=P.resolve(project,studyId)
    next.part.name=part.name.slice(0,200)+' · variant'
    changes.push('New independent variant #'+studyId+' with the active loads and restraints. Original retained.')
   }
   const edit=R.planGeometryEdit(project,studyId,{...part.geometry,...patch})
   project=edit.project
   changes.push(...edit.report)
   continue
  }
  if(op==='material.set'){
   const k=q.material
   check(typeof k==='string'&&Object.hasOwn(m.materials||{},k),'Choose an existing material key.')
   check(Number.isFinite(q.E)&&q.E>0&&Number.isFinite(q.nu)&&q.nu>-1&&q.nu<.5,'Use E > 0 MPa and −1 < ν < 0.5.')
   const mat=m.materials[k]
   check(Object.keys(mat).every(key=>['E','nu','rho','alpha','catalog','thickness'].includes(key)),'Use a simple isotropic elastic material.')
   if(q.rho!==undefined){
    check(Number.isFinite(q.rho)&&q.rho>0,'Density must be positive in tonne/mm³.')
    mat.rho=q.rho
   }
   changes.push(part.name+' / '+k+' · E '+mat.E+' → '+q.E+' MPa, ν '+mat.nu+' → '+q.nu+
    (q.rho!==undefined?', density '+q.rho+' tonne/mm³':'')+'. Custom values replace catalog attribution.')
   mat.E=q.E;mat.nu=q.nu;delete mat.catalog
   continue
  }
  if(['study.duplicate','case.capture','case.combine'].includes(op)){
   check(typeof q.name==='string'&&q.name.trim()&&q.name.length<=100,'Name the study or case.')
   if(op==='study.duplicate'){
    studyId=P.addStudy(project,part.id,study.kind,q.name,structuredClone(study.options))
    P.lookup(project.studies,studyId).loadcase=study.loadcase
    changes.push('Duplicate as study #'+studyId+' '+q.name+' on the same part. Inputs are shared until a case is captured.')
   }else{
    const n=op==='case.combine'?C.add(project,studyId,q.name,q.terms):P.capture(project,studyId,q.name)
    changes.push('Select snapshot #'+n+' '+P.lookup(project.cases,n).name+' for study #'+studyId+'.')
   }
   continue
  }
  const support=op.startsWith('support.'),edit=op.endsWith('.set')
  const list=support?m.supports:m.loads
  if(edit)check(Number.isSafeInteger(q.index)&&q.index>=0&&q.index<list.length,'Unknown zero-based assignment index.')
  const old=edit?list[q.index]:null,group=edit?old.group:q.group
  check(typeof group==='string'&&Object.hasOwn(m.groups||{},group)&&m.groups[group].length,'Select a named group of exterior faces.')
  check(!old?.basis&&!old?.linear,'Edit local or spatially varying assignments in the native editor.')
  const next=old?{...old}:{group}
  const triple=(v,pred)=>Array.isArray(v)&&v.length===3&&v.every(pred)
  let label
  if(support){
   check(triple(q.values,x=>x===null||Number.isFinite(x))&&q.values.some(Number.isFinite)&&(!old||old.values.length<=3),'Use three translations in mm with null for free components.')
   next.values=q.values
   label='XYZ restraint '+q.values.map(x=>x===null?'free':x+' mm').join(' / ')
  }else{
   next.kind=old?.kind??op.split('.')[0]
   if(next.kind==='pressure'){
    check(Number.isFinite(q.value)&&q.vector===undefined,'Give a pressure in MPa.')
    next.value=q.value;label='Pressure '+q.value+' MPa'
   }else{
    check(['force','traction'].includes(next.kind)&&triple(q.vector,Number.isFinite)&&q.value===undefined,'Use an XYZ force or traction vector.')
    next.vector=q.vector
    label=(next.kind==='force'?'Total force ':'Traction ')+'['+q.vector.join(', ')+'] '+(next.kind==='force'?'N':'MPa')
   }
  }
  if(edit)list[q.index]=next
  else list.push(next)
  changes.push((study.loadcase==null?'Part defaults':'Case #'+study.loadcase)+' · '+group+' · '+label+
   (old?' (was '+JSON.stringify(old.values??old.vector??old.value)+')':''))
 }
 P.validate(project)
 const affected=[]
 for(const s of project.studies){
  if(original.studies.some(t=>t.id===s.id)&&P.sameInputs(original,project,s.id))continue
  affected.push('#'+s.id)
  if(s.kind==='structural'&&!s.options.pressureMaps&&!C.reason(P.resolve(project,s.id)))
   L.preview(P.resolve(project,s.id).model)
 }
 if(affected.length)changes.push('New or changed study inputs · '+affected.join(', ')+'. No study will run.')
 check(JSON.stringify(project).length<=32*1024*1024,'Project exceeds the file limit.')
 return {project,studyId,changes}
}
const api={plan}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMAgentPlan=api
})()
