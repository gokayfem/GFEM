// Shared study inputs and execution for browser workers and Node.
;(()=>{
'use strict'
const inNode=typeof module!=='undefined'
function get(file,name){return inNode?require(file):globalThis[name]}
const lib=()=>get('../mechanics/elements','ElementLibrary')
const engines={
 buckling:['../studies/solid-buckling','GFEMSolidBuckling','Solid eigenbuckling'],
 arc:['../studies/arc-study','GFEMArc','Arc-length continuation'],
 harmonic:['../studies/harmonic-study','GFEMHarmonic','Harmonic frequency sweep'],
 moving:['../studies/moving-fluid','GFEMMovingFluid','Moving 3D fluid and solid'],
 solidPath:['../studies/solid-path','GFEMSolidPath','3D solid limit path'],
 cyclic:['../studies/cyclic-solid','GFEMCyclicSolid','Cyclic solid plasticity'],
 visco:['../studies/visco-study','GFEMVisco','Viscoelastic relaxation'],
 thermal:['../studies/thermal-study','GFEMThermal','Heat transfer'],
 impact:['../studies/impact-study','GFEMImpact','Explicit impact'],
 stability:['../studies/stability-study','GFEMStability','Buckling and postbuckling'],
 modes:['../studies/sparse-modes','GFEMSparseModes','Sparse natural frequencies'],
 fsi:['../studies/fsi-study','GFEMFSI','Fluid–structure interaction'],
 convergence:['../studies/convergence-study','GFEMConvergence','Convergence'],
 calibration:['../studies/material-study','GFEMMaterialStudy','Material calibration']
}
function engine(k){
 if(!Object.hasOwn(engines,k))throw Error('Unknown study type '+k)
 return get(...engines[k])
}
const units='mm-N-s-t-°C'
const types={structural:'Structural analysis',...Object.fromEntries(Object.entries(engines).map(([id,r])=>[id,r[2]]))}
const clone=x=>structuredClone(x)
const json=x=>JSON.stringify(x)
function check(ok,message){if(!ok)throw Error(message)}
function dict(x){return x!==null&&typeof x==='object'&&!Array.isArray(x)}
function fields(obj,fields,path){
 check(dict(obj),'Expected an object for '+path)
 const allowed=fields.split(' ')
 for(const key of Object.keys(obj))check(allowed.includes(key),'Unexpected '+path+' field '+key)
}
function name(s){check(typeof s==='string'&&!!s.trim()&&s.length<=240,'Use a nonempty name of up to 240 characters.')}
function lookup(list,id){const x=list.find(p=>p.id===id);check(x,'Missing project reference '+id);return x}
// Translate only the outer file marker. User labels, groups and other model
// inputs must survive round trips verbatim. Retain all version checks.
function canonicalFormat(tag){
 switch(tag){
  case 'forge-project':return 'gfem-project'
  case 'forge-si':return 'gfem-si'
  case 'forge-shot':return 'gfem-shot'
  default:return tag
 }
}
// Same-origin fallback. A new value (even empty) shadows the old one.
// Writes use the current key and never alter an older installation.
function storedValue(storage,key){
 const value=storage.getItem(key)
 if(value!==null||!key.startsWith('gfem-'))return value
 return storage.getItem('forge-'+key.slice('gfem-'.length))
}
function empty(title='Mechanical project'){
 return {format:'gfem-project',version:1,units,name:title,seq:0,parts:[],studies:[],cases:[]}
}
function resolve(p,id){
 const study=lookup(p.studies,id),part=lookup(p.parts,study.part)
 let model=part.model
 if(study.loadcase!=null){
  const c=lookup(p.cases,study.loadcase)
  check(c.part===part.id,'Load case belongs to another part.')
  model={...model,loads:c.loads,supports:c.supports}
  delete model.gravity
  if(c.gravity)model.gravity=c.gravity
 }
 return {study,part,model}
}
// Only the editor opts into immutable snapshots. Mutable Node inputs are
// always validated afresh. Keep counts per frozen model and just one skin.
const sealed=new WeakSet(),counts=new WeakMap(),previews=new WeakMap()
let displayed,displayTop
function seal(x){
 if(typeof x==='number')check(Number.isFinite(x),'Project contains a nonfinite number.')
 if(!x||typeof x!=='object'||sealed.has(x))return
 for(const k in x)if(Object.hasOwn(x,k))seal(x[k])
 Object.freeze(x);sealed.add(x)
}
function snapshot(p){
 seal(p)
 return validate(p)
}
function draft(p){
 return {...p,parts:p.parts.map(q=>({...q})),studies:p.studies.map(s=>({...s,options:{...s.options}})),cases:p.cases.slice()}
}
function display(part){
 const m=part.model
 if(!sealed.has(m))return lib().topology(m)
 if(m!==displayed){
  // Shared immutable geometry & properties keep the same skin on the GPU.
  // Check the complete contract again since new assignments can be invalid.
  const keys=Object.keys(m)
  const reuse=displayed&&keys.length===Object.keys(displayed).length&&
   keys.every(k=>Object.hasOwn(displayed,k)&&(k==='loads'||Object.is(m[k],displayed[k])))
  if(reuse)get('./contract','validateElementModel')(m,lib().types)
  else displayTop=lib().topology(m)
  displayed=m
 }
 return displayTop
}
function validate(p){return validateProject(p)}
function validateProject(p,directStudy){
 fields(p,'format version units name seq parts studies cases','project')
 check(canonicalFormat(p.format)==='gfem-project'&&p.version===1,'Unknown GFEM project format or version.')
 check(p.units===units,'Use '+units+' structural inputs. Unit relabeling is unsafe.')
 name(p.name)
 check(Number.isSafeInteger(p.seq)&&p.seq>=0,'Invalid project sequence.')
 const ids=new Set()
 for(const k of ['parts','studies','cases']){
  check(Array.isArray(p[k])&&p[k].length<=64,'Invalid list or more than 64 '+k)
  for(const q of p[k]){
   name(q.name)
   check(Number.isSafeInteger(q.id)&&q.id>0&&q.id<=p.seq&&!ids.has(q.id),'Invalid or duplicate project ID.')
   ids.add(q.id)
  }
 }
 // A session about to solve an unmodified part will validate the full
 // topology in prepare(), or recheck the contract against the private
 // operator on a hit. Do not build and discard the same skin twice.
 const direct=p.studies.find(s=>s.id===directStudy&&s.kind==='structural'&&
   s.loadcase==null&&s.material==null&&s.temperature==null&&s.options?.pressureMaps===undefined)
 let nodes=0,cells=0
 for(const part of p.parts){
  fields(part,'id name model geometry bodyOf','part')
  check(Array.isArray(part.model?.supports)&&Array.isArray(part.model?.loads),'Project parts require supports and loads arrays, which may be empty.')
  const m=part.model
  if(!counts.has(m)&&!(direct?.part===part.id&&Array.isArray(m.nodes)&&Array.isArray(m.elements))){
   display(part)
   if(sealed.has(m))counts.set(m,true)
  }
  nodes+=m.nodes.length;cells+=m.elements.length
  check(nodes<=50000&&cells<=40000,'Project mesh budget exceeded.')
  if(part.bodyOf!=null)check(Array.isArray(part.bodyOf)&&part.bodyOf.length===m.elements.length&&part.bodyOf.every(v=>v===null||typeof v==='string'),'Invalid original body membership.')
  if(part.geometry!=null)check(dict(part.geometry),'Invalid geometry description.')
 }
 for(const c of p.cases){
  fields(c,'id part name loads supports gravity','load case')
  const m=lookup(p.parts,c.part).model
  check(Array.isArray(c.loads)&&Array.isArray(c.supports),'Expected both loads and supports in a load case.')
  const selected={...m,loads:c.loads,supports:c.supports}
  delete selected.gravity
  if(c.gravity!=null)selected.gravity=c.gravity
  if(!previews.get(c)?.has(m)){
   lib().preview(selected)
   if(sealed.has(c)&&sealed.has(m)){
    if(!previews.has(c))previews.set(c,new WeakSet())
    previews.get(c).add(m)
   }
  }
 }
 for(const s of p.studies){
  fields(s,'id name kind part options loadcase temperature material','study')
  check(Object.hasOwn(types,s.kind),'Unsupported study '+s.kind)
  check(dict(s.options),'Missing study options.')
  resolve(p,s.id)
  if(s.material!=null){
   const source=lookup(p.studies,s.material)
   check(s.kind==='structural'&&source.kind==='calibration'&&source.part===s.part,'A material source must be a calibration on the same mesh.')
  }
  if(s.temperature!=null){
   const source=lookup(p.studies,s.temperature)
   check(s.kind==='structural'&&source.kind==='thermal'&&source.part===s.part,'A temperature source must be a heat study on the same mesh.')
  }
 }
 return p
}
function addStudy(p,part,kind,title,options={}){
 const id=++p.seq
 p.studies.push({name:title||types[kind],id,kind,part,options,loadcase:null,temperature:null,material:null})
 return id
}
function addModel(p,m,kind='structural',options={},geometry){
 const id=++p.seq
 const model=clone(m)
 model.supports??=[];model.loads??=[]
 const part={id,name:m.name||'Part '+id,model}
 if(geometry)part.geometry=geometry
 p.parts.push(part)
 return addStudy(p,id,kind,types[kind],options)
}
function capture(p,id,title){
 const {model,part,study}=resolve(p,id)
 const c={id:++p.seq,part:part.id,name:title,loads:clone(model.loads||[]),supports:clone(model.supports||[])}
 if(model.gravity)c.gravity=clone(model.gravity)
 p.cases.push(c);study.loadcase=c.id
 return c.id
}
function example(kind){
 if(kind==='structural')return {model:get('../models/element-examples','elementExample')('Hex8'),options:{}}
 return engine(kind).example()
}
// Exact input comparison avoids accepting a stale cached result after undo.
// Display labels are intentionally outside the key.
function stamp(p,id){
 const {study:s,model}=resolve(p,id)
 return json([s.part,model,s.kind,s.options,s.temperature==null?null:stamp(p,s.temperature),s.material==null?null:stamp(p,s.material)])
}
// Editor snapshots share their geometry and unchanged option subtrees.
function sameInputs(p,q,id){
 const a=resolve(p,id),b=resolve(q,id),x=a.study,y=b.study
 const same=(x,y)=>x===y||(Object.keys(x).length===Object.keys(y).length&&
  Object.keys(x).every(k=>Object.hasOwn(y,k)&&(x[k]===y[k]||json(x[k])===json(y[k]))))
 return x.kind===y.kind&&x.part===y.part&&same(x.options,y.options)&&same(a.model,b.model)&&
  ['material','temperature'].every(k=>x[k]===y[k]&&(x[k]==null||sameInputs(p,q,x[k])))
}
function parse(raw){
 check(raw.length<=32*1024*1024,'Project exceeds 32 MiB.')
 let m=JSON.parse(raw,(k,v)=>{
  check(!['__proto__','constructor','prototype'].includes(k),'Reserved property '+k)
  check(typeof v!=='number'||Number.isFinite(v),'Project contains a nonfinite number.')
  return v
 })
 if(m?.format)m.format=canonicalFormat(m.format)
 if(m?.format==='gfem-si'){
  fields(m,'format version model','SI case')
  check(m.version===1,'Unsupported SI case version.')
  m=get('./project-units','GFEMUnits')(m.model,'fromSI')
 }
 if(m?.format)return validate(m)
 check(m?.nodes&&m?.elements,'Expected a GFEM project or an Elements case in mm, N and s.')
 const p=empty(m.name||'Imported Elements case')
 addModel(p,m)
 return validate(p)
}
// Updating the part from the case editor must not silently retarget indexed data.
function replace(p,id,m){
 const {part}=resolve(p,id),old=part.model
 const shape=t=>json([t.nodes,t.elements.map(e=>[e.type,e.nodes])])
 check(shape(old)===shape(m),'Geometry or connectivity changed. Add as a separate mesh or preview a named remesh.')
 for(const [key,group] of Object.entries(old.groups||{}))
  check(json(group)===json(m.groups?.[key]),'Region '+key+' changed. Add the edited model separately.')
 if(m.elements.some((e,i)=>e.material!==old.elements[i].material))
  part.bodyOf??=old.elements.map(e=>e.material??null)
 if(part.bodyOf?.every((v,i)=>v===(m.elements[i].material??null)))delete part.bodyOf
 part.model=clone(m)
}
function remove(p,id){
 const s=lookup(p.studies,id)
 check(!p.studies.some(t=>t.temperature===id||t.material===id),'Disconnect dependent structural studies before removing the source study.')
 p.studies=p.studies.filter(t=>t.id!==id)
 if(!p.studies.some(t=>t.part===s.part)){
  p.parts=p.parts.filter(t=>t.id!==s.part)
  p.cases=p.cases.filter(t=>t.part!==s.part)
 }
}
function structural(m,o,rt,sample,solver){
 fields(o,'origin pressureMaps','structural options')
 if(o.pressureMaps!==undefined)m=get('./pressure-map','GFEMPressureMap').compile(m,o.pressureMaps)
 const r=solver?solver.solve(m):lib().solve(m,rt)
 if(r.modal)return {summary:{'First frequency · Hz':r.modal.modes[0].frequency,'Relative residual':r.residual},
  curves:{'Frequency · Hz':r.modal.modes.map((x,i)=>[i+1,x.frequency])},abscissa:'Mode',U:r.U,modal:r.modal}
 const history=get('./reactions','GFEMReactions')(m,r,o.origin)
 const frames=r.transient?.frames||r.steps?.frames
 frames?.forEach((v,i)=>sample(history.historyX[i],history.historyX.at(-1),()=>({U:v.U})))
 // The peak covers every solved frame, including those omitted from playback.
 let peak=0
 for(const {U} of frames||[r])for(const x of U)peak=Math.max(peak,Math.hypot(x[0],x[1],x[2]??0))
 const summary={'Peak translation · mm':peak,
  'Solver':r.solver.method,...(r.solver.method==='pcg'?{'Preconditioner':({mg:'Multigrid',schwarz:'Schwarz'})[r.solver.preconditioner]||'Jacobi','PCG iterations':r.solver.iterations,'Relative residual':r.solver.relativeResidual,...(r.solver.levels?{'Levels':r.solver.levels}:{}),...(r.solver.subdomains?{'Subdomains':r.solver.subdomains}:{})}:{}),
  'Energy · N·mm':r.energy,'Free residual · N or N·mm':r.residual,'Elements':m.elements.length}
 let warning
 if(r.transient){
  // Normalize by the largest energy in the run. A per-frame ratio can be
  // dominated by an early frame that carries negligible energy.
  let scale=Math.abs(frames[0].kinetic+frames[0].strain)
  for(const v of frames)scale=Math.max(scale,Math.abs(v.kinetic)+Math.abs(v.strain),Math.abs(v.work),Math.abs(v.dissipated))
  const drift=scale?r.transient.maxEnergyResidual/scale:0
  summary['Relative energy residual']=drift
  if(drift>.01)warning='Energy residual reaches '+Number((100*drift).toPrecision(3))+'% of the peak energy in this run, above the 1% limit. Reduce the time step and compare results.'
 }
 return {summary,U:r.U,results:r.results,applied:r.f,reactions:r.R,...history,...(warning?{warning}:{})}
}
// Transport only the selected part, its dependencies and active cases.
// The editor has already validated the full project and its budgets.
function inputs(p,id){
 const {part,study}=resolve(p,id)
 const studies=p.studies.filter(s=>s===study||s.id===study.temperature||s.id===study.material)
 const cases=p.cases.filter(c=>studies.some(s=>s.loadcase===c.id))
 return {...p,parts:[part],studies,cases}
}
function runner(rt){
 const solver=lib().session(rt)
 return {execute(p,id,onFrame){
  try{
   if(lookup(p.studies,id).kind!=='structural')solver.clear()
   return execute(p,id,rt,onFrame,solver)
  }catch(e){solver.clear();throw e}
 },clear:solver.clear,get stats(){return solver.stats}}
}
function execute(p,id,rt,onFrame,solver){
 validateProject(p,solver?id:undefined)
 const {study:s,model}=resolve(p,id)
 let linkedHeat,m=solver&&s.kind==='structural'&&s.material==null&&s.temperature==null?model:clone(model)
 if(s.material!=null&&s.temperature==null){
  const source=resolve(p,s.material),cal=engine('calibration')
  m=cal.transfer(m,source.study.options,cal.run(clone(source.model),source.study.options,rt))
 }
 if(s.temperature!=null){
  const source=resolve(p,s.temperature),heat=engine('thermal')
  const t=heat.run(clone(source.model),{...source.study.options,couple:false},rt)
  if(s.material!=null){
   const cal=resolve(p,s.material)
   m=engine('calibration').transferField(m,cal.study.options,t.temperature)
  }
  linkedHeat=t.summary
  m=heat.transfer(m,source.study.options,t.temperature)
 }
 const timeline=[],N=Math.max(2,Math.min(100,Math.floor(80000/m.nodes.length)))
 let last=-1
 function sample(at,end,get){
  const begin=s.kind==='harmonic'?(s.options.start??0):0
  const slot=at===end?N:Math.min(N-1,Math.floor((N-1)*(at-begin)/(end-begin)+1e-12))
  if(!onFrame&&slot<=last)return
  const frame={at,...get()}
  if(onFrame)onFrame(frame)
  if(slot<=last)return
  timeline.push(frame)
  last=slot
 }
 const r=s.kind==='structural'?structural(m,s.options,rt,sample,solver):engine(s.kind).run(m,clone(s.options),rt,sample)
 if(linkedHeat){
  for(const key of ['Boundary envelope excursion · K','Run minimum · °C','Run maximum · °C'])
   if(key in linkedHeat)r.summary[key]=linkedHeat[key]
 }
 if(m.elements.some(e=>e.type==='Hex8I')&&((s.kind==='modes'&&s.options.hex8iMass!=='dynamic')||r.modal))
  r.warning='Nodal Hex8I inertia can differ from CalculiX. Try Dynamic inertia in Sparse natural frequencies on affine enhanced bricks. On a 64 × 1 × 1 beam the sixth frequencies differed by 14.12% with poor shape agreement. Refine in every direction and compare mode shapes.'
 if(s.material!=null&&s.temperature!=null){
  r.cellProperties=lib().topology(m).cells.map(({pr})=>({E:pr.E,nu:pr.nu,eigen:pr.eigen}))
  const E=r.cellProperties.map(t=>t.E)
  r.summary['Min. modulus · MPa']=Math.min(...E)
  r.summary['Max. modulus · MPa']=Math.max(...E)
 }
 if(s.kind==='harmonic'){
  const peak=r.peak.frequency
  if(!timeline.some(f=>f.at===peak)){
   timeline.push({at:peak,U:r.U})
   timeline.sort((a,b)=>a.at-b.at)
  }
  r.initialFrame=timeline.findIndex(f=>f.at===peak)
 }
 if(timeline.length>1)r.timeline=timeline
 return r
}
const api={units,types,empty,addStudy,addModel,capture,remove,lookup,replace,resolve,validate,parse,example,stamp,execute,engine,snapshot,draft,display,runner,inputs,sameInputs,canonicalFormat,storedValue}
if(inNode)module.exports=api
else globalThis.GFEMProject=api
})()
