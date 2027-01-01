;(()=>{
'use strict'
const {types,topology}=ElementLibrary, el=k=>document.getElementById('el'+k)
const make=(parent,tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;parent.append(a);return a}
function list(parent,name,options,selected,change){
 const l=make(parent,'label','','ekv')
 make(l,'span',name)
 const a=make(l,'select')
 for(const [id,label] of options)a.add(new Option(label,id))
 a.value=selected;a.onchange=()=>change(a.value)
 return a
}
const cap=(p,t)=>make(p,'div',t,'ecap')
const label=(p,k)=>{const r=make(p,'label','','ekv');make(r,'span',k);return r}
const input=(r,v,callback)=>{const a=make(r,'input');a.type='number';a.step='any';a.value=v??'';a.onchange=()=>callback(a);return a}
const kv=(p,k,v)=>make(label(p,k),'span',v)
const val=x=>!Number.isFinite(x)?'—':Math.abs(x)<1e-12?'0':String(+x.toPrecision(6))
let model,top,result,tab='props',selected=-1,material='*',view,jsonDirty=false,loadIndex=0,supportIndex=0
gfemLazy(gfemParts,'Pin',()=>pinLug(gfemParts.Lug))
gfemLazy(gfemParts,'Yielding',()=>pinLug(gfemParts.Lug,true))
const contactStudies={}
for(const [key,build] of Object.entries({
 Hard:()=>contactExamples.hardPin(gfemParts.Lug),HardFine:()=>contactExamples.hardPin(gfemParts.Refined),
 HardLocal:()=>({...contactExamples.hardPin(globalThis.localMeshes[4]),steps:{factors:[1]},name:'Rigid pin · local refinement'}),
 HardDense:()=>contactExamples.hardPin(globalThis.denseLug),
 Hertz:()=>hertzModel(0),Slider:()=>sliderModel(),Pulses:()=>contactExamples.twoLoads()
}))gfemLazy(contactStudies,key,build)
const timeline=makeHistoryView(el,()=>{selected=-1;el('probe').hidden=true;show()})
const updateMap=makeContactView(el,probe)
const vibration=makeModeView(el,()=>{selected=-1;el('probe').hidden=true;show()})
const frequencyCases={Modes:modalBeam()}
const groups={'Free vibration':Object.keys(frequencyCases),'Contact and load paths':Object.keys(contactStudies),'Mechanical part':Object.keys(gfemParts),'Mechanics studies':Object.keys(advancedExamples),'Solid elements':Object.keys(Shapes).filter(k=>types[k].dim===3).concat('Hex8I'),'Planar and axisymmetric':Object.keys(Shapes).filter(k=>types[k].dim===2),'Members and surfaces':Object.keys(Structures),'Assembly':['Mixed']}
const aliases={Impact:'gap rebound',Yielding:'lug on pin',Pin:'lug contact',Hex8I:'enhanced brick',Mixed:'braced frame',Lug:'curved Tet10',Refined:'fine lug · Tet10',Tube:'pressure cylinder'}
for(const [family,keys] of Object.entries(groups)){
 const g=make(el('type'),'optgroup');g.label=family
 keys.forEach(k=>g.append(new Option(({Hard:'Hard pin',HardLocal:'Hard pin · local refinement',HardFine:'Hard pin · refined',HardDense:'Hard pin · dense',Hertz:'Hertz',Slider:'Slider',Pulses:'Two loads'})[k]||frequencyCases[k]?.name||advancedExamples[k]?.name||k+(aliases[k]||types[k]?.name?' · '+(aliases[k]||types[k].name):''),k)))
}
const custom=new Option('User model','user');custom.disabled=true;el('type').add(custom)
function message(text,err=false){el('status').textContent=text;el('foot').classList.toggle('error',err)}
function output(){
 const out=el('data');out.replaceChildren()
 el('results').disabled=el('meshOut').disabled=!result
 if(!result){
  if(jsonDirty||!model)return
  try{
   const a=ElementLibrary.preview(model)
   cap(out,'Before solve')
   kv(out,'Active DOFs',a.n);kv(out,'Band width',a.w)
   if(a.n*a.w*a.w>9e8||a.n*a.w>4e6)make(out,'small','Wide connectivity. Automatic mode uses sparse storage.')
   const t=[0,0,0,0,0,0]
   a.f.forEach((f,n)=>{for(let d=0;d<3;d++){
    const j=(d+1)%3,k=(d+2)%3,x=model.nodes[n]
    t[d]+=f[d];t[3+d]+=f[3+d]+x[j]*f[k]-x[k]*f[j]
   }})
   const fmt=v=>v.map(y=>Math.abs(y)<1e-10?0:val(y)).join(' / ')
   if(top.cells[0].mode===3)kv(out,'Axial force · N',val(t[1]))
   else {kv(out,'Force · XYZ · N',fmt(t.slice(0,3)));kv(out,'Moment · N·mm',fmt(t.slice(3)))}
   for(const a1 of a.patches.slice(0,6))if(a1.area!=null)kv(out,a1.group,val(a1.area)+' mm²')
   make(out,'small','Surface and nodal loads at factor 1. Moments use the origin. Excludes gravity and contact.')
  }catch(e){make(out,'small',e.message)}
  return
 }
 if(result.modal){
  cap(out,'Natural frequencies')
  kv(out,'Active / free DOFs',result.nd+' / '+result.solver.free)
  kv(out,'Max. relative residual',result.residual.toExponential(2))
  vibration.summary(out,make,top.cells[0].mode===3)
  if(model.elements.some(e=>e.type==='Hex8I'))
   make(out,'small','Nodal Hex8I inertia can differ from CalculiX. In Project → Sparse natural frequencies, choose Dynamic inertia on affine enhanced bricks. On a 64 × 1 × 1 beam the sixth frequencies differed by 14.12% with poor shape agreement. Refine in every direction and compare mode shapes.')
  return
 }
 const r=result,p=r.results.map(v=>v.peak).filter(v=>v!==null)
 cap(out,r.steps||r.transient?'Solution · final frame':'Solution')
 kv(out,'Nodes / elements',model.nodes.length+' / '+model.elements.length);kv(out,'Active / free DOFs',r.nd+' / '+r.solver.free);kv(out,'Solver',r.solver.method);kv(out,r.solver.method==='pcg'?'Operator entries':'Factor entries',r.solver.entries)
 if(r.solver.method==='pcg'){if(r.solver.preconditioner)kv(out,'Preconditioner',r.solver.preconditioner==='mg'?'Multigrid':'Schwarz');kv(out,'PCG iterations',r.solver.iterations);kv(out,'Relative residual',val(r.solver.relativeResidual))}
 kv(out,'Max. displacement',val(Math.max(...r.U.map(v=>Math.hypot(...v.slice(0,3)))))+' mm')
 if(p.length)kv(out,'Peak sampled Mises',val(Math.max(...p))+' MPa')
 kv(out,r.steps||r.transient?'Stored energy':'Strain energy',val(r.energy)+' N·mm')
 if(r.steps||r.transient)kv(out,'Material dissipation',val(r.results.reduce((s,e)=>s+(e.dissipation??0),0))+' N·mm')
 if(r.transient)kv(out,'Max. energy residual',val(r.transient.maxEnergyResidual)+' N·mm')
 const contact=r.results.flatMap(v=>v.contact??[])
 if(contact.length){
  cap(out,model.contact?'Hard contact · final step':'Penalty contact · final frame')
  const c=r.steps?.frames.at(-1)?.contact
  if(c){
   kv(out,'Obstacle XYZ · N',c.reaction.map(x=>val(x)).join(' / '))
   if(/^Hard/.test(el('type').value))showPinStudy(out,make)
   kv(out,'Gap defect',c.gapError.toExponential(2)+' mm')
   kv(out,'Active area',val(c.activeArea)+' mm²')
   if(model.contact.friction){
    kv(out,'Sliding area',val(c.slidingArea)+' mm²')
    kv(out,'Friction work',val(c.frictionWork)+' N·mm')
   }
   make(out,'small','Point pressures may be nonunique. Inspect mean face pressure and reaction across meshes.')
  }
  kv(out,'Peak pressure',val(contact.reduce((v,q)=>Math.max(v,q.pressure),0))+' MPa')
  kv(out,'Max. penetration',val(contact.reduce((v,q)=>Math.max(v,-q.gap),0))+' mm')
 }
 const axis=top.cells[0].mode===3
 const rr=r.R.map(v=>v.slice())
 r.results.forEach((e,i)=>{
  const cell=model.elements[i]
  if(cell.type==='Ground1')e.axes[0].forEach((x,d)=>{rr[cell.nodes[0]][d]-=x*e.resultants[0].force})
 })
 for(const moment of axis?[false]:[false,true]){
  const dirs=axis?[1]:[0,1,2]
  const deformed=top.cells.some(c=>c.pr.hyperelastic)
  const coords=deformed?model.nodes.map((x,id)=>x.map((v,i)=>v+r.U[id][i])):model.nodes
  const all=[['Applied',r.f,coords],['Support',rr,coords]]
  if(contact.length)all.push(['Obstacle',contact.map(p=>p.reaction),contact.map(p=>p.point)])
  if(r.inertiaAndDamping)all.push(['− inertia & damping',r.inertiaAndDamping.map(a=>a.map(v=>-v)),coords])
  const sums=all.map(([name,rows,points])=>{
   let size=0
   const v=dirs.map(i=>rows.reduce((s,f,id)=>{
    const x=points[id],j=(i+1)%3,k=(i+2)%3
    const a=moment?(f[i+3]??0)+x[j]*f[k]-x[k]*f[j]:f[i]
    size+=Math.abs(a)
    return s+a
   },0))
   return {v,size,name}
  })
  cap(out,axis?'Axial force · N':moment?'Moments at origin · XYZ · N·mm':'Forces · XYZ · N')
  const cutoff=1e-11*Math.max(...sums.map(s=>s.size))
  sums.forEach(({v,name})=>{
   const row=kv(out,name,v.map(x=>Math.abs(x)<cutoff?'0':val(x)).join(' / '))
   row.title=v.join(' / ')
  })
 }
 make(out,'small','Click an element for stress samples and nodal results. Drag to orbit, Shift-drag to pan and scroll to zoom.')
}
const draft=regionEditor({panel:el('regions'),show,make,list,label,input,cap,commit(next,action,summary){
 const t=topology(next)
 model=next;top=t;el('type').value='user'
 if(action?.kind)loadIndex=next.loads.length-1
 if(action?.values)supportIndex=next.supports.length-1
 if(action?.material)material=action.material
 else if(material!=='*'&&!Object.hasOwn(next.materials??{},material))material=Object.keys(next.materials??{})[0]||'*'
 props();conditions();changed()
 changeTab(action?.material?'props':action?'bc':'regions');message(summary)
}})
el('check').onclick=()=>checkElements(()=>{
 if(draft.pending())throw Error('Create or clear the draft region before checking the case.')
 return jsonDirty?JSON.parse(el('source').value):model
},
 jsonDirty?null:i=>{changeTab('props');probe(i)})
function show(){
 const frame=vibration.display(timeline.display(result))
 updateMap(model,top,frame,selected)
 const picks=draft.sync(model,top,tab==='regions'),pending=draft.pending()
 for(const id of ['type','open','remesh','skin'])el(id).disabled=pending
 el('mode').disabled=pending||el('type').value==='Tube'
 el('save').title=pending?'Save committed case only. Draft facets are excluded. Uncommitted cell selections are also excluded.':'Save current case'
 view?.data(model,top,frame,selected,picks)
}
// Keep at most one idle static operator. Edits cancel active jobs immediately.
const local=ElementLibrary.session()
let job,idle,retire
function release(){
 clearTimeout(retire)
 idle?.terminate();idle=null
 local.clear()
}
function background(){
 const session=ElementLibrary.session()
 self.onmessage=({data})=>{
  try{
   const result=session.solve(data),packed=GFEMTransfer.pack(result)
   postMessage({result,stats:session.stats,...packed},packed.values?[packed.blocks.buffer,packed.values.buffer]:[])
  }catch(err){postMessage({error:err.message||String(err)})}
 }
}
function endJob(){
 job?.terminate();job=undefined;el('cancel').hidden=true;el('solve').disabled=false
}
function resetResult(){
 endJob()
 result=null;timeline.reset(null);vibration.reset(null);selected=-1;el('probe').hidden=true
 output()
}
function clearEditedCards(m){
 let removed=false
 for(const p of [m?.props,...Object.values(m?.materials??{})]){
  if(p?.catalog&&Array.isArray(p.catalog.values)&&!validateElementModel.matchesCatalog(p)){
   delete p.catalog;removed=true
  }
 }
 return removed
}
function changed(){
 if(clearEditedCards(model))props()
 resetResult();el('source').value=JSON.stringify(model,null,2)
 message('Inputs changed. Select Solve to update the solution.')
 show()
 kept.edited()
}
const kept=GFEMDrafts.elements({read:()=>({model,type:el('type').value,link:linked}),report:message,focus:()=>el('solve').focus({preventScroll:true}),
 load(item,link){
  if(draft.pending())throw Error('Create or clear the draft region before restoring another model.')
  const m=JSON.parse(item.text)
  ready(m,true);linked=link??null
  el('type').value=item.type;if(!el('type').value)el('type').value='user'
  props();changeTab('props')
  message('Restored '+(m.name||'model')+'. Select Solve to update the solution.')
  if(item.pending!=null){changeTab('json');el('source').value=item.pending;jsonDirty=true;resetResult();show();message('Restored unapplied JSON edits. Select Solve.')}
 }})
const globalAxes=[1,0,0,0,1,0,0,0,1]
const materialKeys=['E','nu','rho','orthotropic']
function checkCard(c){
 if(!model)return 'Open a model in Elements first.'
 if(jsonDirty)return 'Apply pending JSON edits in Elements first.'
 const base=material==='*'
 if(Object.hasOwn(model.materials??{},'*'))return 'Rename the material called * in JSON before assigning a card.'
 if(!base&&!Object.hasOwn(model.materials??{},material))return 'Select a defined material.'
 const p=c?.props
 if(!Number.isFinite(p?.rho)||p.rho<=0)return 'Elements requires positive density.'
 if(p.ortho!=null){
  if(!Array.isArray(p.ortho)||p.ortho.length!==9||!p.ortho.every(Number.isFinite))return 'Supply nine orthotropic constants.'
  const [a,b,d,u,v,w,g,h,j]=p.ortho
  const x=u*Math.sqrt(b/a),y=v*Math.sqrt(d/b),z=w*Math.sqrt(d/a)
  if(!(Math.min(a,b,d,g,h,j)>0&&1-x*x>1e-14&&1-z*z-(y+x*z)**2/(1-x*x)>1e-14))
   return 'The orthotropic compliance must be positive definite.'
 }else if(!(Number.isFinite(p.E)&&p.E>0&&Number.isFinite(p.nu)&&p.nu>-1&&p.nu<.5))
  return 'Elements requires a positive modulus and a Poisson ratio between −1 and 0.5.'
 if(model.transient?.restart||model.steps?.restart)return 'Remove the restart state before changing materials.'
 if(!base&&model.props?.orthotropic)return 'Resolve the inherited orthotropic law in JSON first.'
 let count=0
 for(const e of model.elements){
  if(base&&e.material!=null)return 'Select a named material to avoid changing inherited properties across regions.'
  if(!base&&e.material!==material)continue
  count++
  if(['Ground1','Spring2','Bushing2'].includes(e.type))return 'Springs, supports and bushings use connector stiffness.'
  if(materialKeys.some(k=>e.props?.[k]!=null))return 'Remove per-element material overrides in this region first.'
  const q={...model.props,...model.materials?.[material],...e.props}
  if(q.layers||q.plastic||q.hyperelastic||q.interface||q.viscosity)
   return 'Select a linear elastic region without layers, plasticity, viscosity or interface laws.'
  if(p.ortho&&(types[e.type]?.dim!==3||e.type==='Hex8I'||q.bbar||q.mixed))
   return 'Orthotropy requires standard 3D solids with pointwise volume strain and no mixed pressure.'
 }
 return count?'':'The selected material has no assigned elements.'
}
function applyCard(c){
 const reason=checkCard(c)
 if(reason)throw Error(reason)
 const data=material==='*'?model.props:model.materials[material]
 const {E,nu,rho,ortho}=c.props
 // The solid kernel takes nu12, nu23, nu13 followed by G12, G23, G13 and a row-major rotation.
 const replacement=ortho?{orthotropic:[...ortho,...globalAxes],rho}:{E,nu,rho}
 const next={...data}
 for(const key of materialKeys)delete next[key]
 Object.assign(next,replacement,{catalog:{name:c.name,origin:c.origin??'',source:c.source??'',note:c.note??'',...Cards.credits(c),values:[...(replacement.orthotropic??[E,nu]),rho]}})
 const base=material==='*'
 const candidate=base?{...model,props:next}:{...model,materials:{...model.materials,[material]:next}}
 const updated=topology(candidate)
 if(base)model.props=next
 else model.materials[material]=next
 top=updated
 props();changed()
}
globalThis.catalogTargets.elements={
 label:()=> 'Elements · '+(material==='*'?'Base properties':material),
 check:checkCard,apply:applyCard,
 hint:c=>c.props?.ortho?'Replaces the current law and sets material axes 1, 2, 3 to global X, Y, Z.':
  'Replaces the elastic law and density. Section geometry and free strain are retained.'
}
const propertyUnits={
 E:['stress','210 GPa'],area:['area','1 in²'],thickness:['length','0.25 in'],
 width:['length','2 in'],height:['length','4 in'],k:['stiffness','100 lbf/in']
}
function quantityInput(parent,name,data,id){
 const [kind,example]=propertyUnits[id],unit=GFEMQuantity.families[kind].units[0]
 const row=label(parent,name),field=make(row,'input'),hint=make(row,'small','e.g. '+example,'propertyUnit')
 field.type='text';field.spellcheck=false;field.value=data[id]
 field.setAttribute('aria-label',name)
 hint.id='elUnit'+id;hint.setAttribute('aria-live','polite')
 field.setAttribute('aria-describedby',hint.id)
 const read=()=>GFEMQuantity.parse(field.value,kind,unit)
 field.onfocus=()=>{hint.textContent='e.g. '+example}
 field.oninput=()=>{
  field.removeAttribute('aria-invalid')
  try{hint.textContent='= '+Number(read().toPrecision(12))+' '+unit}
  catch(e){field.setAttribute('aria-invalid','true');hint.textContent=e.message}
 }
 field.onkeydown=e=>{
  if(e.key==='Enter'||e.key==='Escape'){
   e.preventDefault()
   if(e.key==='Escape')field.value=data[id]
   field.blur()
  }
 }
 field.onblur=()=>{
  let value
  try{value=read()}catch(e){
   field.value=data[id];field.removeAttribute('aria-invalid')
   hint.textContent=e.message+' Kept '+data[id]+' '+unit+'.'
   return
  }
  hint.textContent='e.g. '+example;field.removeAttribute('aria-invalid')
  field.value=value
  if(value!==data[id]){data[id]=value;changed()}
 }
}
function props(){
 const p=el('propslist');p.replaceChildren()
 el('title').textContent=model.name||'Structural model'
 el('note').textContent=model.notes||'Static small-strain model in mm and N. Configure materials and assignments before solving.'
 const names=Object.keys(model.materials||{})
 if(material!=='*'&&!names.includes(material))material='*'
 if(el('type').value==='HardLocal'){
  const level=localStudy.findIndex(r=>r.nodes===model.nodes.length&&r.cells===model.elements.length)
  if(level>=0){
   const entries=localStudy.map((r,i)=>[i,r.crown_target_mm+' / '+r.bulk_cap_mm+' · '+r.cells+' cells'])
   list(p,'Crown / bulk · mm',entries,level,v=>{
    try{
     const next=GFEMRegions.remesh(model,localMeshes[+v],topology)
     next.name=model.name;next.notes=model.notes
     ready(next,true);kept.edited();run()
    }catch(e){props();message('Mesh unchanged. '+e.message,true)}
   })
  }
 }
 if(names.length)list(p,'Material',[['*','Base properties'],...names.map(n=>[n,n])],material,v=>{material=v;props()})
 if(!model.modal)list(p,'Solver',[['auto','Automatic'],['sparse','Sparse'],['pcg','Iterative · PCG'],['pcg-mg','PCG · Multigrid'],['pcg-schwarz','PCG · Schwarz'],['band','Banded'],['multiplier','Multipliers · small']],model.solver??'auto',v=>{model.solver=v;changed()})
 const data=material==='*'?(model.props??={}):model.materials[material]
 const ts=[...new Set(model.elements.map(e=>e.type))]
 const config={E:'Modulus · MPa',nu:'Poisson ratio',eigen:'Free strain',thickness:'Thickness · mm',area:'Area · mm²',width:'Section width · mm',height:'Section height · mm',k:'Stiffness · N/mm',shear:'Shear factor'}
 cap(p,'Definition')

 if(data.catalog){
  const tag=make(p,'small',data.catalog.name+' · '+data.catalog.origin)
  tag.title=data.catalog.source
 }
 if(data.orthotropic){
  const global=globalAxes.every((x,i)=>data.orthotropic[i+9]===x)
  make(p,'small','Orthotropic · '+(global?'global X, Y, Z':'custom axes in JSON'))
  kv(p,'E1 / E2 / E3 · MPa',data.orthotropic.slice(0,3).map(val).join(' / '))
 }
 for(const [id,k] of Object.entries(config)){
  if(model.modal&&id==='eigen')continue
  if(!(id in data)&&!(id==='eigen'&&'E' in data)&&!(id==='shear'&&ts.includes('BeamT2')))continue
  if(propertyUnits[id]&&Number.isFinite(data[id]))quantityInput(p,k,data,id)
  else input(label(p,k),data[id]??(id==='shear'?5/6:0),a=>{data[id]=a.valueAsNumber;changed();if(id==='eigen')props()})
 }
 const plane=model.elements.some(e=>types[e.type]?.dim===2)
 el('mode').hidden=!plane;el('mode').disabled=el('type').value==='Tube';el('mode').value=model.mode||'stress'
 const count=new Map
 model.elements.forEach(e=>count.set(e.type,(count.get(e.type)||0)+1))
 for(const [key,num] of count)kv(p,key,num+' elements')
 if(names.length||model.elements.some(e=>e.props))make(p,'small','Per-element properties override named materials. Named materials override base properties.')
 if(ts.some(x=>x==='Hex8'||x==='Hex8I')){
  list(p,'Brick formulation',[['Hex8','Standard'],['Hex8I','Enhanced'],['both','Mixed']],ts.includes('Hex8')?ts.includes('Hex8I')?'both':'Hex8':'Hex8I',v=>{
   if(v==='both')return props()
   if(v==='Hex8I'&&model.elements.some(cell=>{
    if(!['Hex8','Hex8I'].includes(cell.type))return false
    const q={...model.props,...(cell.material==null?{}:model.materials?.[cell.material]),...cell.props}
    return q.bbar||q.plastic||q.orthotropic||q.hyperelastic
   })){
    props();message('Use pointwise volume strain and linear isotropic elasticity before switching to enhanced bricks.',true)
    return
   }
   const old=model.elements.map(c=>c.type)
   for(const cell of model.elements)if(['Hex8','Hex8I'].includes(cell.type)){
    cell.type=v
   }
   try{top=topology(model);el('type').value='user';props();changed()}
   catch(e){model.elements.forEach((c,i)=>c.type=old[i]);props();message(e.message,true)}
  })
 }
 if(!data.orthotropic&&top.cells.some(c=>ElementLibrary.meanAllowed(c.e.type,c.mode)&&(material==='*'||c.e.material===material))){
  list(p,'Volume strain',[['local','Pointwise'],['mean','Mean · B-bar']],(data.bbar??model.props?.bbar)?'mean':'local',v=>{
   data.bbar=v==='mean';changed();props()
  })
  make(p,'small','Mean volume strain can reduce locking near ν = 0.5. Applies to Hex8 and to Quad4 in plane strain or axisymmetry.')
 }
 bushingPanel({model,p,data,ts,list,cap,label,input,make,changed,props})
 analysisPanel({model,top,p,data,ts,list,cap,label,input,make,changed,props,conditions,kv})
}
function modifyPaths(i,remove){
 const paths=(model.steps||model.transient)?.loadFactors
 if(Array.isArray(paths)){if(remove)paths.splice(i,1);else paths.push(null)}
}
// Remember display choices without adding fields to the exported assignments.
const conditionUnits=new WeakMap()
function conditionGroup(p,obj,name,kind,field,keys,start=0,active){
 const {units}=GFEMQuantity.families[kind],base=units[0]
 if(!conditionUnits.has(obj))conditionUnits.set(obj,{})
 const choices=conditionUnits.get(obj)
 let unit=choices[name]||base
 const free=field==='values',scalar=field==='value'
 const select=list(p,name+' units',units.map(u=>[u,u]),unit,changeUnit)
 const row=scalar?label(p,'Inward'):make(p,'div','','ehoriz')
 const value=i=>scalar?obj.value:obj[field]?.[i+start]??(free?null:0)
 const fields=keys.map((key,i)=>{
  const ix=i+start,control=input(scalar?row:make(row,'label',key),null,a=>{
   let v=null
   if(!free||a.value!==''||a.validity.badInput){
    try{v=GFEMQuantity.convert(a.valueAsNumber,kind,unit,base)}
    catch(e){refresh();message(e.message+' Kept the previous value.',true);return}
   }
   if(v===value(i))return
   if(scalar)obj.value=v
   else{
    obj[field]??=[0,0,0]
    while(obj[field].length<=ix)obj[field].push(free?null:0)
    obj[field][ix]=v
   }
   changed()
  })
  if(free)control.placeholder='Free'
  if(active&&!active.has(ix)&&!value(i))control.disabled=true
  return control
 })
 function refresh(){
  // Convert from the untouched source, never from a rounded screen value.
  const values=fields.map((_,i)=>{
   const v=value(i)
   if(!Number.isFinite(v))return ''
   return unit===base?v:Number(GFEMQuantity.convert(v,kind,base,unit).toPrecision(14))
  })
  if(scalar)row.firstChild.textContent='Inward · '+unit
  fields.forEach((a,i)=>{a.value=values[i];a.title=keys[i]+' · '+unit})
 }
 function changeUnit(next){
  const previous=unit
  unit=next
  try{refresh();choices[name]=unit}
  catch(e){select.value=unit=previous;message(e.message,true)}
 }
 refresh()
}
function conditions(){
 const p=el('bc');p.replaceChildren()
 make(p,'small','Click a surface or a planar edge to add a restraint or load. Choose a single facet or its named region.')
 const regions=Object.keys(model.groups||{})
 const active=new Set()
 for(const c of top.cells){
  for(const d of c.dofs)active.add(d)
  if(active.size===6)break
 }
 for(const isLoad of model.modal?[false]:[false,true]){
  const a=isLoad?model.loads:model.supports
  const setIndex=i=>isLoad?loadIndex=i:supportIndex=i
  let idx=Math.min(isLoad?loadIndex:supportIndex,a.length-1),obj=a[idx]
  const head=cap(p,isLoad?'Loads':'Restraints');head.classList.add('elist')
  const btn=(txt,cb)=>make(head,'button',txt).onclick=()=>{cb();conditions();props();changed()}
  btn('+ Add',()=>{
   const scope=regions.length?{group:regions[isLoad&&regions.length>1?1:0]}:{nodes:[0]}
   if(isLoad)modifyPaths(a.length,false)
   setIndex(a.length);a.push({...scope,...(isLoad?{kind:regions.length?'force':'nodal',vector:[100,0,0]}:{values:[0,0,0]})})
  })
  if(!obj)continue
  btn('Remove',()=>{if(isLoad)modifyPaths(idx,true);a.splice(idx,1);setIndex(Math.max(0,idx-1))})
  list(p,'Edit',a.map((q,i)=>[i,(i+1)+' · '+(q.group??'Nodes')]),idx,v=>{setIndex(+v);conditions()})
  const rebuild=()=>{conditions();changed()}
  list(p,'Region',[['','Node IDs'],...regions.map(s=>[s,s])],obj.group||'',v=>{
   if(v){obj.group=v;delete obj.nodes}
   else {obj.nodes=[0];delete obj.group;if(isLoad){obj.kind='nodal';delete obj.moment;delete obj.point;delete obj.value;delete obj.linear;obj.vector??=[0,0,0]}}
   rebuild()
  })
  if(obj.nodes){
   const a=make(label(p,'IDs from 1'),'input')
   a.value=obj.nodes.map(n=>n+1).join(', ')
   a.onchange=()=>{obj.nodes=a.value.trim().split(/[,\s]+/).map(i=>Number(i)-1);changed()}
  }
  if(isLoad)list(p,'Distribution',(obj.group?[['force','Total force'],['remote','Remote force / couple'],['pressure','Pressure'],['traction','Traction'],['nodal','Per node']]:[['nodal','Per node']]),obj.kind,v=>{
   obj.kind=v;delete obj.linear;delete obj.moment;delete obj.point;delete obj.vector;delete obj.value;if(v==='pressure')obj.value=0;else obj.vector=[0,0,0];rebuild()
  })
  const rot=active.has(3)||active.has(4)||active.has(5)
  const axis=top.cells[0].mode===3?['Radial','Axial','Z']:['X','Y','Z']
  if(!isLoad){
   list(p,'Coordinates',[['world','Global'],['local','Local axes']],obj.basis?'local':'world',v=>{
    if(v==='world')delete obj.basis
    else obj.basis=[[1,0,0],[0,1,0],[0,0,1]]
    rebuild()
   })
   if(obj.basis){
    make(p,'small','Local axes in global X, Y, Z. Enter perpendicular unit vectors or rotate about Z. Directions stay fixed through the history.')
    obj.basis.forEach((a,i)=>{
     const row=make(p,'div','','ehoriz')
     for(let j=0;j<3;j++)input(make(row,'label','XYZ'[i]+'·'+'xyz'[j]),a[j],c=>{a[j]=c.valueAsNumber;changed()})
    })
    input(label(p,'Set Z angle · °'),null,ctl=>{
     const a=ctl.valueAsNumber*Math.PI/180,s=Math.sin(a),c=Math.cos(a)
     obj.basis=[[c,s,0],[-s,c,0],[0,0,1]];rebuild()
    })
   }
   conditionGroup(p,obj,'Translation','length','values',axis,0,active)
   if(rot)conditionGroup(p,obj,'Rotation','angle','values',['Rx','Ry','Rz'],3,active)
   make(p,'small','Leave an entry blank for free motion.')
  }else{
   if(obj.kind==='pressure')conditionGroup(p,obj,'Pressure','stress','value',['Inward'])
   else if(obj.kind==='traction')conditionGroup(p,obj,'Traction','stress','vector',axis,0,active)
   else conditionGroup(p,obj,'Force','force','vector',axis,0,active)
   if(rot&&obj.kind==='nodal')conditionGroup(p,obj,'Moment','moment','vector',['Mx','My','Mz'],3,active)
   if(obj.kind==='remote'){
    conditionGroup(p,obj,'Moment','moment','moment',['Mx','My','Mz'])
    list(p,'Application point',[['center','Centroid'],['point','XYZ']],obj.point?'point':'center',v=>{
     if(v==='point')obj.point=[0,0,0];else delete obj.point;rebuild()
    })
    if(obj.point)conditionGroup(p,obj,'Global point','length','point',axis)
   }
   if(obj.kind==='nodal')make(p,'small','Each listed node receives the full load.')
   if(['traction','pressure'].includes(obj.kind)){
    list(p,'Multiplier',[['0','Uniform'],['1','A + Bx + Cy + Dz']],obj.linear?1:0,v=>{
     if(+v)obj.linear=[1,0,0,0];else delete obj.linear
     rebuild()
    })
    if(obj.linear){
     make(p,'small','Multiplier uses global coordinates in mm.')
     const row=make(p,'div','','ehoriz')
     for(const [i,key] of ['A','B','C','D'].entries())
      input(make(row,'label',key),obj.linear[i]??0,a=>{obj.linear[i]=a.valueAsNumber;changed()})
    }
   }
  }
 }
 const ctx={model,top,p,make,cap,label,list,input,props,conditions,changed,message}
 equationEditor(ctx)
 if(!model.modal)contactEditor(ctx)
}
function changeTab(k){
 if(k!=='regions'&&draft.pending())return message('Create or clear the draft region first.',true)
 if(jsonDirty&&k!=='json'){message('Solve the JSON edits or reopen a case before switching editors.',true);return}
 const paintDraft=tab==='regions'||k==='regions'
 tab=k
 if(paintDraft){
  vibration.stop()
  selected=-1;el('probe').hidden=true;el('data').hidden=k==='regions'
  el('mag').disabled=el('quantity').disabled=k==='regions'
  show()
 }
 all('[data-model]').forEach(b=>{const on=b.dataset.model===k;b.classList.toggle('active',on);el(b.dataset.model).hidden=!on})
 el('body').scrollTop=0
}
let linked=null
function ready(m,same=false){
 clearEditedCards(m)
 const t=topology(m)
 m.supports??=[];m.loads??=[]
 if(!Array.isArray(m.supports)||!Array.isArray(m.loads)||!m.supports.every(a=>Array.isArray(a.values))||!m.loads.every(a=>a.kind==='pressure'||Array.isArray(a.vector)))throw Error('Invalid restraint or load definitions')
 if(!same)kept.replaced()
 linked=null;model=m;top=t;jsonDirty=false;loadIndex=supportIndex=0;material=Object.keys(m.materials??{})[0]||'*'
 resetResult();props();conditions();el('source').value=JSON.stringify(m,null,2);show();view.reset()
}
el('cancel').onclick=()=>{resetResult();message('Solve cancelled.');show()}
function publish(data,stats){
 result=data;timeline.reset(result);vibration.reset(result)
 if(result.modal)message('Solved   ·   '+result.solver.free+' free DOFs    ·    Undamped vibration    ·    '+result.modal.modes.length+' modes    ·    Mesh convergence unchecked')
 else message('Solved   ·   '+result.nd+' DOFs    ·    '+result.solver.method+(stats?.reused?'    ·    Reused linear system':'')+'    ·    Free residual '+result.residual.toExponential(2)+' (N or N·mm)    ·    Mesh convergence unchecked')
 output();show()
}
function run(){
 try{
  if(tab==='regions'){
   if(draft.pending()){message('Create the draft region or clear it before solving.',true);return}
   changeTab('props')
  }
  if(jsonDirty){const token=linked;ready(JSON.parse(el('source').value),true);linked=token;el('type').value='user';props();kept.edited()}
  resetResult();top=topology(model)
  clearTimeout(retire)
  if(model.nodes.length<1000&&!model.modal&&!model.steps&&!model.transient){
   if(idle)release()
   const data=local.solve(model)
   if(local.stats?.retained)retire=setTimeout(release,60000)
   publish(data,local.stats);return
  }
  local.clear()
  show();message('Solving in background…')
  el('cancel').hidden=false;el('solve').disabled=true
  if(idle){job=idle;idle=null}
  else{
   const source=el('engine').textContent+'\n;('+background.toString()+')()'
   const url=URL.createObjectURL(new Blob([source],{type:'application/javascript'}))
   try{job=new Worker(url)}finally{URL.revokeObjectURL(url)}
  }
  const worker=job
  worker.onmessageerror=worker.onerror=e=>{
   if(job===worker){resetResult();message('Worker failed. '+(e.message||'Cannot read result.'),true)}
   else if(idle===worker)release()
  }
  worker.onmessage=({data})=>{
   if(worker!==job)return
   if(data.error){endJob();message(data.error,true);return}
   if(data.stats?.retained){
    idle=worker;job=null;worker.onmessage=null
    retire=setTimeout(release,60000)
   }
   endJob()
   publish(GFEMTransfer.restore(data),data.stats)
  }
  job.postMessage(model)
 }catch(e){release();resetResult();message(e.message,true);show()}
}
function example(){
 let type=el('type').value
 if(type==='user'){
  const previous=model.mode
  model.mode=el('mode').value
  try{top=topology(model);props();conditions();changed()}
  catch(e){model.mode=previous;props();message(e.message,true)}
  return
 }
 const mode=el('mode').value
 const part=frequencyCases[type]||contactStudies[type]||gfemParts[type]||advancedExamples[type]
 ready(part?structuredClone(part):elementExample(type,mode))
 changeTab('props');el('mag').value=part?.obstacles||part?.props?.hyperelastic||type==='Impact'?'1':'auto';el('quantity').value=type==='Truss2'||type==='Spring2'||type==='Ground1'?'axial':'u';run()
}
const current=()=>result
function probe(i,face){
 if(draft.pick(face))return
 vibration.stop()
 const result=vibration.display(timeline.display(current()))
 selected=i
 const p=el('probe');p.hidden=i<0;show()
 if(i<0)return
 p.replaceChildren()
 const b=make(p,'button','Close');b.style.float='right';b.onclick=()=>probe(-1)
 const e=model.elements[i],r=result?.results?.[i]
 make(p,'strong','Element '+(i+1)+'   ·   '+e.type+(r?.energy!=null?'   ·   '+val(r.energy)+' N·mm':''))
 if(face&&!jsonDirty){
  const bar=make(p,'div','','econtrol'),scope=make(bar,'select')
  scope.setAttribute('aria-label','Picked region')
  scope.add(new Option('Single face / edge',''))
  for(const [name,q] of Object.entries(model.groups??{}))
   if(q.some(a=>a.length===face.length&&face.every(i=>a.includes(i))))scope.add(new Option(name,name))
  for(const load of model.modal?[false]:[false,true]){
   make(bar,'button',load?'Apply load':'Restrain').onclick=()=>{
    let group=scope.value
    if(!group){
     model.groups??={};let n=1
     while(model.groups['Picked '+n])n++
     group='Picked '+n;model.groups[group]=[face.slice()]
    }
    if(load){loadIndex=model.loads.length;modifyPaths(loadIndex,false);model.loads.push({kind:'pressure',group,value:1})}
    else{supportIndex=model.supports.length;model.supports.push({group,values:[0,0,0]})}
    conditions();props();changed();changeTab('bc')
    message('Added '+(load?'1 MPa pressure':'zero translations')+' on '+group+'. Edit Conditions and select Solve.')
   }
  }
 }
 function table(cols,rows){
  const tbl=make(p,'table'),h=make(tbl,'tr')
  cols.forEach(k=>make(h,'th',k))
  for(const row of rows){const tr=make(tbl,'tr');row.forEach(v=>make(tr,'td',typeof v==='number'?val(v):String(v)))}
 }
 if(result?.modal)make(p,'b','Mass-normalized modal coefficients · full amplitude')
 table(['Node','X','Y','Z',...(result?['Ux','Uy','Uz','Rx','Ry','Rz']:[])],e.nodes.map(j=>[j+1,...model.nodes[j],...(result?.U[j]||[])]))
 if(r?.contact?.length){
  make(p,'b','Contact quadrature · reference XYZ, gap in mm and pressure in MPa')
  table(['Region','X','Y','Z','Gap','Pressure',...(model.contact?['Shear (MPa)','State']:[])],
   r.contact.map(q=>[q.group,...q.point,q.gap,q.pressure,...(model.contact?[Math.hypot(...q.friction)/q.area,q.status]:[])]))
 }
 if(r?.samples.length){
  make(p,'b','Stress samples (MPa) · '+(r.axes?'local axes':top.cells[i].mode===3?'radial, axial, hoop':'global axes'))
  table(['Point','σxx','σyy','σzz','τxy','τyz','τxz','von Mises'],r.samples.map((v,j)=>[j+1,...v]))
 }
 if(r?.resultants?.length)make(p,'small','Section or connector resultants · '+JSON.stringify(r.resultants,(k,v)=>typeof v==='number'?+val(v):v))
}
all('[data-model]').forEach(b=>b.onclick=()=>changeTab(b.dataset.model))
el('source').oninput=()=>{jsonDirty=true;resetResult();message('Unapplied JSON edits. Select Solve.');show();kept.typing(el('source'))}
el('type').onchange=el('mode').onchange=example
let replaceMesh=false
el('open').onclick=()=>{replaceMesh=false;el('file').click()}
el('remesh').onclick=()=>{
 if(jsonDirty){message('Apply JSON edits before replacing the mesh.',true);return}
 replaceMesh=true;el('file').click()
}
el('file').onchange=async a=>{
 const file=a.target.files[0];if(!file)return
 const prior=model,editor=el('source').value,replacing=replaceMesh
 try{
  if(file.size>8388608)throw Error('Model size limit is 8 MiB.')
  const s=await file.text(),mesh=file.name.toLowerCase().endsWith('.msh')
  const m=mesh?readElements(s):JSON.parse(s)
  const skipped=mesh&&m.notes?' '+m.notes:''
  if(model!==prior||editor!==el('source').value||draft.pending())throw Error('The case changed while reading the file. Finish your edits and reopen the file.')
  if(replacing){
   const transfer=GFEMRegions.remesh(model,m,topology)
   transfer.name=model.name||file.name;transfer.notes=(model.notes||'')+(model.notes?.includes(skipped.trim())?'':skipped)
   ready(transfer);el('type').value='user';props();kept.edited();changeTab('bc')
   message('Transferred by name and geometry. Inspect the highlighted regions, then select Solve to confirm.'+skipped);return
  }
  if(mesh){m.name=file.name;m.notes='Set material properties and add restraints and loads in Conditions. Imported properties are placeholders.'+skipped}
  ready(m);el('type').value='user';props();kept.edited();changeTab('props')
  if(mesh)message('Mesh loaded. Assign material, restraints and loads.'+skipped);else run()
 }catch(e){
  if(model===prior)message('File rejected. Previous case retained. '+e.message,true)
  else message('File operation interrupted. '+e.message,true)
 }
 finally{a.target.value=''}
}
globalThis.openShellModel=m=>{
 if(draft.pending())throw Error('Create or clear the draft region in Elements before replacing the mesh.')
 if(jsonDirty)throw Error('Apply or save pending JSON edits in Elements first.')
 document.querySelector('[data-page=elements]').click()
 el('type').value='user'
 ready(m);kept.edited()
 changeTab('props')
 message('New surface model. Confirm shell thickness and material, then assign restraints and loads.')
}
globalThis.projectEditor={
 hasPendingLink(project){return linked?.key===project&&(jsonDirty||draft.pending())},
 take(){
  if(draft.pending()||jsonDirty)throw Error('Commit the pending Elements draft first.')
  if(!model)throw Error('Open Elements and select a mesh first.')
  return structuredClone(model)
 },
 open(m,owner){
  if(draft.pending()||jsonDirty)throw Error('Finish the pending Elements draft before opening a project mesh.')
  document.querySelector('[data-page=elements]').click()
  ready(structuredClone(m));linked=owner
  el('type').value='user';changeTab('props')
  message('Project mesh copy. Use To Project after editing the materials or boundary conditions.')
 }
}
el('project').onclick=()=>{
 try{
  const m=projectEditor.take()
  globalThis.toProject(m,linked)
  kept.settled()
 }catch(e){message(e.message,true)}
}
el('skin').onclick=()=>{
 try{
  if(jsonDirty)throw Error('Apply JSON edits before copying the surface.')
  openSurface(elementSkin(model))
 }catch(e){message(e.message,true)}
}
el('solve').onclick=run
el('save').onclick=()=>{
 if(draft.pending())message('Saved the committed case only. Draft facets are excluded. Uncommitted cell selections are also excluded.')
 let text=el('source').value
 if(jsonDirty){
  try{
   const draft=JSON.parse(text)
   if(clearEditedCards(draft))text=JSON.stringify(draft,null,2)
  }catch{} // Preserve an unfinished JSON draft.
 }
 downloadText('elements.json',jsonDirty?text:JSON.stringify(model,null,2))
 kept.exported()
}
el('results').onclick=()=>downloadText('results.json',JSON.stringify({model,result}))
el('meshOut').onclick=()=>downloadText('results.msh',elementMSH(model,result))
for(const [name,sym] of Object.entries({solve:'solve',save:'save',open:'open',results:'table',meshOut:'mesh',fit:'fit',reset:'iso'}))
 el(name).insertAdjacentHTML('afterbegin',icon(sym,16))
document.querySelector('[data-page=elements]').addEventListener('click',()=>{
 if(!view){view=makeElementView(el,probe);el('type').value='Lug';example();kept.start()}else show()
})
})()


