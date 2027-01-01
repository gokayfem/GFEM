;(()=>{
'use strict'
const U=GFEMMeasure,P=GFEMProject, $=id=>document.getElementById('pj'+id)
const pretty=v=>JSON.stringify(v,null,2),json=JSON.stringify
const mediaDemo=document.documentElement.dataset.startMedia==='yes'||['#media','#film'].includes(location.hash)
if(mediaDemo)document.documentElement.dataset.startMedia='yes'
const stressDemo=location.hash==='#stress'
let initialStress=stressDemo
const rotorDemo=stressDemo||mediaDemo||location.hash==='#rotor'||document.documentElement.dataset.demo==='rotor'
const adaptiveDemo=location.hash==='#adaptive'||document.documentElement.dataset.demo==='adaptive'
const storage=adaptiveDemo?'gfem-adaptive-demo-v1':rotorDemo?'gfem-rotor-demo-v1':'gfem-project-v1'
let inspection
const messages=projectLog()
const history=[],cache=new Map(),chart=projectChart($('plot'),$('readout'))
let idle,retire,visibleNodes
function release(){clearTimeout(retire);idle?.terminate();idle=null}
window.addEventListener('pagehide',release)
let p,id,view,tab='details',worker,owner,visiblePart
// The project file's seq allocates IDs. It does not change on every edit.
let docKey,revision=0
const notifyAssistant=()=>queueMicrotask(()=>window.dispatchEvent(new Event('gfem:project')))
const extras={
 adaptive:['structural','Adaptive refinement · Tet4 cantilever'],
 rotor:['structural','Six-spoke rotor · drive load'],
 mixedImpact:['impact','Impact · dissimilar materials','mixed'],
 mapped:['structural','Measured face pressure'],
 quadratic:['buckling','Quadratic solid column','quadratic'],
 seam:['thermal','Nonmatching thermal interface','nonmatching'],
 enhanced:['modes','Hex8I · dynamic inertia','enhanced'],
 multi:['impact','Three-body impact','multi'],
 bore:['structural','Loaded bore · editable radius'],
 bracket:['structural','Bonded bracket · combined loads'],
 creep:['visco','Viscoelastic creep','creep'],
 softening:['calibration','Thermal softening','linkedExample'],
 column:['stability','Column buckling','column'],spatial:['convergence','Mesh refinement','spatial'],
 tabulated:['calibration','Temperature and strain rate','tabulated']
}
const fmt=v=>typeof v!=='number'?String(v):String(+v.toPrecision(7))
function node(parent,type,value,cl){
 const q=document.createElement(type)
 if(value!=null)q.textContent=String(value)
 if(cl)q.className=cl
 parent.append(q)
 return q
}
function status(s,error=false){$('status').textContent=s;$('foot').classList.toggle('error',error);if(!s.startsWith('Structural units'))messages.record(s,error,p?.studies.find(q=>q.id===id)?.name||p?.name||'Project')}
function safe(fn){return (...args)=>{try{return fn(...args)}catch(e){status(e.message,true)}}}
function menu(q,rows,value){
 q.replaceChildren(...rows.map(([k,v])=>new Option(v,String(k))))
 if(value!=null)q.value=value
}
function button(parent,label,fn,tag){
 const b=node(parent,'button',label)
 if(tag)b.id='pj'+tag
 const symbol={edit:'geo',capture:'save',editLoads:'force',editSupport:'bc',Combine:'couple',si:'native',rotate:'rotate',replace:'mesh',export:'save',chamber:'mesh'}[tag]
 if(symbol)b.insertAdjacentHTML('afterbegin',icon(symbol,15))
 b.onclick=safe(fn);return b
}
function info(parent,s){return node(parent,'div',s,'pjinfo')}
function row(parent,label){const r=node(parent,'label',null,'pjrow');node(r,'span',label);return r}
function measured(parent,label,value,kind=U.dimension(label)){
 if(!kind||(!Array.isArray(value)&&!Number.isFinite(value)))return kv(parent,label,value)
 const v=x=>x==null?'Free':fmt(U.convert(x,kind))
 kv(parent,U.title(label,kind),Array.isArray(value)?value.map(v).join(' / '):v(value))
}
function kv(parent,label,value){node(row(parent,label),'span',fmt(value))}
function dialog(title,action,build){
 const origin=document.activeElement,original=p,active=id
 GFEMFocus.remember($('panel'))
 if($('dialog'))return
 for(const sheet of $('work').querySelectorAll('.viewOptions:not([hidden])'))sheet.closeDock()
 const box=node($('work'),'dialog')
 $('work').prepend(box)
 box.id='pjdialog'
 box.setAttribute('aria-label',title)
 const path=node(box,'div',null,'dock-path')
 button(path,'‹ Back',()=>close())
 node(path,'span','Project  /  '+(id?study(p).name:'New part'))
 node(box,'h2',title)
 const body=node(box,'div');body.id='pjDialogBody'
 // The draft is graphical only. The validated model changes only on Apply.
 let preview=false
 body.previewLoad=load=>{
  if(p!==original||id!==active)return
  const {part,model}=P.resolve(p,id)
  preview=true
  $('field').value='bc'
  $('field').disabled=$('mag').disabled=true
  const scope=outline.assignmentScope(model,load,true)
  view.data(model,P.display(part),null,-1,scope)
 }
 const bar=node(box,'div',null,'pjbar')
 const why=node(bar,'span');why.id='pjDialogError';why.setAttribute('role','alert')
 const commands=$('run').closest('#pjCommands')
 const escape=e=>{if(e.key==='Escape'&&box.getClientRects().length&&!e.defaultPrevented){e.preventDefault();close()}}
 const close=()=>{
  window.removeEventListener('keydown',escape)
  for(const sheet of box.querySelectorAll('.viewOptions'))sheet.closeDock()
  box.close();box.remove()
  commands.inert=$('focus').disabled=$('Units').disabled=false
  if(preview){$('field').disabled=false;if(p===original&&id===active)render()}
  ;(origin?.isConnected?origin:document.getElementById(origin?.id)||GFEMFocus.find(origin)||$('details')).focus({preventScroll:true})
 }
 button(bar,'Cancel',close)
 const ok=button(bar,action,async()=>{
  try{
   if(p!==original||active!==id)throw Error('Study changed. Return to Setup and reopen the editor.')
   const next=await apply()
   close()
   if(typeof next==='function')safe(next)()
  }catch(e){why.textContent=e.message}
 },'confirm')
 ok.className='pjprimary'
 box.onclose=()=>box.remove()
 let apply
 try{apply=build(body)}catch(e){box.remove();throw e}
 commands.inert=$('focus').disabled=$('Units').disabled=true
 box.show()
 window.addEventListener('keydown',escape)
 body.querySelector('input:not([hidden]):not([disabled]),select,textarea')?.focus({preventScroll:true})
 if(innerWidth<=760)box.scrollIntoView({block:'nearest'})
}
const autosave=projectStorage({key:storage,persist:!(adaptiveDemo||mediaDemo||stressDemo),indicator:$('storage'),
 report:(s,show)=>show?status(s,true):messages.record(s,true,p?.name||'Project'),
 restore:(doc,k)=>{set(doc,doc.studies.some(q=>q.id===k)?k:undefined,true,true);status('Restored previous project · '+doc.name)},
 current:()=>p,download:()=>$('save').click()})
const store=autosave.write
let cancelPreview
function stop(){
 cancelPreview?.()
 worker?.terminate();worker=null
 $('cancel').hidden=true;$('run').disabled=!id
}
function pick(n){
 inspection=null
 stop();id=n
 render();status('Structural units · mm, N, s, tonne, MPa. Heat data use the units in Setup.')
}
function set(next,sid,save=true,newDocument=false){
 if(autosave.loading)throw Error('The saved project is still loading. Try again in a moment.')
 P.snapshot(next)
 const serialized=json(next)
 if(new Blob([serialized]).size>32*1024*1024)throw Error('Project exceeds the 32 MiB file limit. Split it into smaller projects before adding more data.')
 stop()
 if(save&&p){
  history.push([p,id,docKey])
  if(history.length>10)history.shift()
 }
 for(const k of cache.keys()){
  if(!next.studies.some(s=>s.id===k)||!P.sameInputs(p,next,k))cache.delete(k)
 }
 if(newDocument)autosave.replaced(p,id,serialized,!save)
 p=next
 if(newDocument)docKey=undefined
 ++revision
 if(!p.studies.length)release()
 tab='details';pick(sid??p.studies[0]?.id)
 store(serialized)
}
function edit(fn){
 const draft=P.draft(p)
 const target=fn(draft)??id
 set(draft,target)
}
function addExample(doc,key){
 if(key==='bracket')return bracketProject(doc)
 const [kind,title,f]=extras[key]||[key,P.types[key],'example']
 const x=key==='adaptive'?{model:GFEMStressRefine.example(),options:{}}:
  key==='rotor'?{model:gfemRotor,options:{}}:key==='mapped'?GFEMPressureMap.example():key==='bore'?GFEMMeshTools.loadedBore():f==='example'?P.example(kind):P.engine(kind)[f]()
 if(kind==='impact'&&!x.options.pairs)x.options.friction??=0
 const n=P.addModel(doc,x.model,kind,x.options,x.geometry)
 const s=P.lookup(doc.studies,n)
 s.name=title
 if(key!=='seam'&&['thermal','calibration'].includes(kind)){
  const link=P.addStudy(doc,s.part,'structural',kind==='thermal'?'Thermal expansion':'Calibrated response')
  const dst=P.lookup(doc.studies,link)
  dst[kind==='thermal'?'temperature':'material']=s.id
  if(x.thermal){
   dst.temperature=P.addStudy(doc,s.part,'thermal','Steady temperature',x.thermal)
   dst.name='Temperature-dependent response'
  }
 }
 return n
}
 const exampleGroups={
  'Geometry and loads':['rotor','bracket','bore','mapped','structural'],
  'Stability':['column','buckling','quadratic','arc','solidPath','stability'],
  'Vibration and impact':['modes','enhanced','harmonic','impact','multi','mixedImpact'],
  'Heat and fluids':['thermal','seam','moving','fsi'],
  'Material response':['calibration','tabulated','softening','cyclic','creep','visco'],
  'Refinement':['adaptive','convergence','spatial']
 }
 const labels=new Map([...Object.entries(P.types),...Object.entries(extras).map(([k,v])=>[k,v[1]])])
 const examples=$('example')
 examples.replaceChildren()
 for(const [group,keys] of Object.entries(exampleGroups)){
  const opt=node(examples,'optgroup');opt.label=group
  for(const k of keys)if(labels.has(k)){opt.append(new Option(labels.get(k),k));labels.delete(k)}
 }
 for(const [k,label] of labels)examples.append(new Option(label,k))
 examples.value=adaptiveDemo?'adaptive':'rotor'
function open(){
 if(view)return
 view=makeElementView($,(i,inds,nodal)=>{
  if(i<0){$('probe').textContent='';return}
  const m=P.resolve(p,id).model,e=m.elements[i]
  const facet=inds&&FacetSelection.key(inds)
  const labels=inds?Object.entries(m.groups||{}).filter(([k,list])=>list.some(a=>FacetSelection.key(a)===facet)).map(r=>r[0]):[]
  const result=cache.get(id)?.result
  const press=(result?.timeline?.[+$('time').value]??result)?.cellPressure?.[i]
  const field=$('field').value,peak=result?.results?.[i]?.peak
  const quantity=(value,kind)=>fmt(U.convert(value,kind))+' '+U.unit(kind)
  let sample=''
  if(field==='fluidP'&&press!=null)sample=quantity(press,'stress')
  if(field==='vm'&&peak!=null)sample='Cell peak '+quantity(peak,'stress')
  if(Number.isFinite(nodal))sample='Interpolated '+(field==='t'?quantity(nodal,'temperature'):result?.modal||result?.modes?fmt(nodal)+' relative':quantity(nodal,'length'))
  if(field==='bc'&&!worker&&!$('dialog')&&labels.length)outline.atFace(labels,i)
  $('probe').textContent=['Element '+(i+1),e.type,e.material,...labels,sample].filter(Boolean).join('  /  ')
 })
 menu($('type'),Object.entries(P.types))
 p=autosave.open(doc=>{
  p=doc;docKey=undefined;++revision
  begin()
 })
 if(autosave.loading){p=P.empty('Loading saved project…');pick();return}
 begin()
}
function begin(){
 const loadedKey=autosave.restored,storeOK=autosave.ok
 if(!p){
  p=P.empty(adaptiveDemo?'Adaptive Tet4 cantilever':rotorDemo?'Rotor under eccentric load':'Thermal expansion study')
  id=addExample(p,adaptiveDemo?'adaptive':rotorDemo?'rotor':'thermal')
  if(adaptiveDemo){P.resolve(p,id).part.model.solver='pcg-mg';$('wire').checked=true}
 }else id=p.studies[0]?.id
 P.snapshot(p)
 $('storage').textContent=adaptiveDemo||mediaDemo||stressDemo?'Demo · Save project to keep edits':!storeOK?'Autosave unavailable · Save project':loadedKey?'Restored local project':'Autosave on edit'
 if(rotorDemo&&!loadedKey){
  $('wire').checked=false
  view.style.quality.value='fine'
  if(stressDemo)view.style.palette.value='classic'
  view.style.contours.checked=true
 }
 pick(id)
 if((rotorDemo||adaptiveDemo)&&!loadedKey)run()
}
function study(doc){return P.lookup(doc.studies,id)}
function options(){
 const s=study(p)
 if(s.kind==='impact'&&s.options.restart)throw Error('Clear the checkpoint before editing impact options. Use Pause at step to set the next stop.')
 dialog(s.name+' · Study options','Apply',body=>{
  info(body,notes[s.kind])
  const t=node(body,'textarea');t.spellcheck=false;t.value=pretty(s.options)
  return ()=>{edit(d=>{study(d).options=JSON.parse(t.value)})}
 })
}
const notes={
 buckling:'Unit dead load gives initial stress. Multiply that load by the selected factor to estimate a linear critical load. Fully integrated Hex8 may lock in bending. Refine and compare formulations.',
 arc:'Trace equilibria under proportional dead loads. Arc radius controls each step. Load scale weights the load multiplier relative to displacement. Check residual and repeat with a smaller radius.',
 harmonic:'Linear steady-state vibration. Applied forces oscillate in phase. The first view is the sampled peak. Each frame shows the motion at the positive probe crest. Sweep resolution and mode count affect accuracy.',
 moving:'A compressible pressure-only fluid and neo-Hookean Tet4 solids share interface nodes. Both meshes move. The selected fluid uses density and bulk modulus. Verify energy, interface work and cell volumes.',
 solidPath:'Guided compression of neo-Hookean solids. Selected nodes move down the global Y axis together. Travel is in mm. A negative slope indicates decreasing load under displacement control.',
 cyclic:'Small-strain J2 plasticity with isotropic and kinematic hardening. Turns are signed actuator displacements in mm. The incremental work and loop depend on the path.',
 visco:'Generalized Maxwell solid. The step load is held. Each branch has a dimensionless fraction and a relaxation time tau in seconds. All solids share one spectrum.',
 structural:'Uses the selected case and its study settings. Edit the part or load case in Elements. Optional origin [x,y,z] in mm sets the reaction moment reference.',
 thermal:'Solid heat conduction. k in W/(m·K), cp in J/(kg·K), rho in tonne/mm³, alpha in µm/(m·K). Named boundaries use °C, flux in W/m² or h in W/(m²·K).',
 impact:'Free neo-Hookean Tet4 bodies. Declared penalty pairs with optional Coulomb friction. Time in s, velocity in mm/s. Pressure follows the moving face. Check penetration and energy drift.',
 fsi:'Small acoustic disturbances in a 1D fluid column coupled to a planar face. Length in mm, speed in mm/s, pressure in MPa and density in tonne/mm³.',
 modes:'Undamped vibration by sparse inverse iteration. Use a modal case with positive mass and no loads. Verify eigenpair residuals and mesh sensitivity.',
 stability:'Frame2 column prestress buckling or a displacement-controlled truss path. Node IDs in options start at zero. Travel is in mm.',
 convergence:'Refines time or space until a response metric meets a tolerance or the study reaches its limit. Check which metric and levels were compared.',
 calibration:'Fit virgin monotonic strain and stress (MPa) samples, or evaluate a temperature (°C) and rate (1/s) table. Link to a structural study to use the material.'
}
function solverSettings(parent,m){
 const current=m.solver??'auto'
 const eligible=!m.steps&&!m.transient&&!m.obstacles&&!m.equations?.length&&
  !m.contact&&!m.modal&&!m.supports?.some(q=>q.basis)&&m.elements.every(e=>{
   if(!['Tet4','Hex8'].includes(e.type))return false
   const props={...m.props,...m.materials?.[e.material],...e.props}
   return !props.bbar&&!props.plastic&&!props.hyperelastic&&!props.viscosity
  })
 if(!eligible&&!current.startsWith('pcg'))return
 const choices=[['auto','Auto']]
 if(eligible)choices.push(['pcg','PCG · diagonal'],['pcg-mg','PCG · multigrid'],['pcg-schwarz','PCG · Schwarz'])
 if(!choices.some(([key])=>key===current))choices.push([current,current])
 const ctl=node(row(parent,'Part solver'),'select');ctl.id='pjsolver'
 menu(ctl,choices,current)
 ctl.onchange=safe(()=>edit(d=>{
  const {part}=P.resolve(d,id)
  part.model={...part.model,solver:ctl.value}
 }))
 if(!eligible)info(parent,'Select Auto. PCG requires linear Tet4 or fully integrated Hex8 solids and Cartesian supports.')
 else if(p.studies.some(q=>q.id!==id&&q.part===study(p).part))info(parent,'Changing the solver updates all studies on this part.')
}
function details(parent,{model,part,study:s}){
 const buttons=()=>node(parent,'div',null,'pjbuttons')
 node(parent,'h3',P.types[s.kind])
 const name=node(row(parent,'Study'),'input');name.value=s.name
 name.onchange=safe(()=>edit(d=>{study(d).name=name.value.trim()}))
 kv(parent,'Shared part',part.name+' · #'+part.id)
 kv(parent,'Nodes / elements',model.nodes.length+' / '+model.elements.length)
 const select=(key,label,rows,base)=>{
  const ctl=node(row(parent,label),'select');ctl.id='pj'+key
  menu(ctl,[['',base],...rows.map(x=>[x.id,x.name+' · #'+x.id])],s[key]??'')
  ctl.onchange=safe(()=>edit(d=>{study(d)[key]=ctl.value?+ctl.value:null}))
 }
 select('loadcase','Loads and supports',p.cases.filter(x=>x.part===s.part),'Part defaults')
 if(s.kind==='structural'){
  if(s.temperature&&s.material)info(parent,'Both links active. Use an elastic property table. Each cell uses its thermal mean at the selected strain rate.')
  for(const [k,t,kind] of [['temperature','Temperature','thermal'],['material','Material fit','calibration']]){
   select(k,t,p.studies.filter(x=>x.part===s.part&&x.kind===kind),'None')
  }
 }
 const actions=buttons();actions.classList.add('pjObjectActions')
 if(s.kind==='moving')button(actions,'Chamber mesh…',()=>{
  dialog('Add a sealed chamber','Add chamber',body=>{
   info(body,'Creates a separate benchmark part with the original materials, restraints and 360-step pressure preload. Edits to your current part stay with that part.')
   const size=node(row(body,'Mesh size'),'select');size.id='pjChamberSize'
   menu(size,[[1,'288 tetrahedra · 1 lid layer'],[2,'2,304 tetrahedra · 2 layers'],[3,'7,776 tetrahedra · 3 layers']],'2')
   info(body,'All three mesh directions change. Compare interface motion, pressure and work. Even the two finest results remain sensitive to mesh size.')
   return ()=>edit(d=>{
    const q=+size.value,x=GFEMMovingFluid.example(q*4,q)
    x.model.name+=' · '+x.model.elements.length+' cells'
    return P.addModel(d,x.model,'moving',x.options)
   })
  })
 },'chamber')
 button(actions,'Edit in Elements',()=>{
  const token={partId:s.part,study:id,key:p}
  projectEditor.open(model,token);owner=token
 },'edit')
 button(actions,'Capture load case',()=>{
  dialog('Name a reusable load case','Capture',body=>{
   info(body,'Copies loads, gravity and supports for use by studies on this part. Measured pressure maps stay with the study and are excluded from this snapshot.')
   const n=node(row(body,'Name'),'input');n.value='Load case '+(p.cases.length+1)
   return ()=>edit(d=>{P.capture(d,id,n.value.trim())})
  })
 },'capture')
 projectLoads(services,actions,{model,part,study:s})
 combineUI(services,actions,{model,part,study:s})
 if(s.kind==='structural'&&!s.temperature&&!s.material)button(actions,'SI case',()=>{
  const applied=s.options.pressureMaps?GFEMPressureMap.compile(model,s.options.pressureMaps):model
  const data={format:'gfem-si',version:1,model:GFEMUnits(applied,'toSI')}
  downloadText('case-SI.json',pretty(data))
 },'si').title='Export supported linear case in m, N and kg. Project → Open converts back.'
 projectTransform(services,actions,{study:s,model,part})
 button(actions,'Remesh…',()=>geometry.replace(part),'replace')
 node(parent,'h3','Study settings')
 info(parent,notes[s.kind])
 if(s.kind==='structural'&&!model.modal){
  solverSettings(parent,model)
  const point=s.options.origin??[0,0,0]
  const label=Array.isArray(point)&&point.length===3?point.map(fmt).join(' / '):'Edit…'
  button(row(parent,'Moment origin · mm'),label,()=>dialog('Moment origin · global coordinates','Set origin',body=>{
   const lengths=U.group(body,'length','Coordinate units')
   const inputs=['X','Y','Z'].map((axis,i)=>{
    const q=node(row(body,axis+' · mm'),'input')
    q.id='pjOrigin'+axis;q.value=point[i]??0
    lengths.attach(q)
    return q
   })
   return ()=>{
    const origin=inputs.map(q=>U.read(q))
    if(!origin.every(Number.isFinite))throw Error('Enter three finite coordinates.')
    edit(d=>{study(d).options.origin=origin})
   }
  }),'origin').title='Edit the X, Y and Z reference coordinates'
 }
 if(['modes','harmonic'].includes(s.kind)&&model.elements.some(e=>e.type==='Hex8I')){
  const mass=node(row(parent,'Hex8I inertia'),'select');mass.id='pjHexMass'
  menu(mass,[['nodal','Nodal · condensed'],['dynamic','Dynamic · internal motion']],s.options.hex8iMass??'nodal')
  mass.onchange=safe(()=>edit(d=>{study(d).options.hex8iMass=mass.value}))
  info(parent,'Dynamic inertia requires affine Hex8I throughout, positive density, Cartesian restraints and no point inertia. The mode view shows external nodal motion.')
 }
 const dimensions=studyDimensions[s.kind]
 if(dimensions&&Object.keys(dimensions).some(k=>typeof s.options[k]==='number'))
  info(parent,'Enter values in the units shown or add a compatible suffix. Hover over a field for accepted units.')
 for(const [k,v] of Object.entries(s.options)){
  if(k==='hex8iMass'&&['modes','harmonic'].includes(s.kind)&&model.elements.some(e=>e.type==='Hex8I'))continue
  if(s.kind==='solidPath'&&['nodes','steps','travel'].includes(k)||s.kind==='cyclic'&&['nodes','axis','turns','increments'].includes(k))continue
  if(s.kind==='impact'&&['pairs','master','slave','penalty'].includes(k))continue
  if(['origin','pressureMaps'].includes(k)&&s.kind==='structural')continue
  if(['boundaries','interfaces','samples','table'].includes(k)&&['calibration','thermal'].includes(s.kind))continue
  if(k==='restart'&&s.kind==='impact'){
   info(parent,'A checkpoint is attached. Run resumes from it. Clear it before changing the model, load or solver.')
   button(buttons(),'Clear checkpoint',()=>edit(d=>{delete study(d).options.restart}),'clearRestart')
   continue
  }
  const label=optionLabel(k)
  if(v===null||typeof v==='object'){
   const btn=button(row(parent,label),Array.isArray(v)?'Edit · '+v.length+' entries':'Edit…',options)
   btn.title='Edit JSON options';continue
  }
  const q=node(row(parent,label),'input')
  if(k==='pauseAfter')q.id='pjpauseAfter'
  q.type=typeof v==='number'?'number':typeof v==='boolean'?'checkbox':'text';q.step='any'
  if(q.type==='checkbox')q.checked=v
  else q.value=v
  if(s.kind==='impact'&&s.options.restart&&k!=='pauseAfter')q.disabled=true
  if(typeof v==='number'&&dimensions&&Object.hasOwn(dimensions,k)){
   const kind=dimensions[k]
   q.type='text';q.spellcheck=false;q.autocomplete='off'
   q.title='Accepted units · '+GFEMQuantity.families[kind].units.join(', ')
   q.onkeydown=e=>{
    if(e.key==='Escape')q.value=v
    if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();q.blur()}
   }
   q.onchange=safe(()=>{
    try{
     const x=GFEMQuantity.parse(q.value,kind,U.base(kind))
     if(kind==='temperature'){
      if(x< -273.15)throw Error('Temperature is below absolute zero.')
     }else if(k==='start'){
      if(x<0)throw Error('Start frequency cannot be negative.')
     }else if(k!=='pressure'&&x<=0)throw Error('Enter a positive value.')
     if(x!==v)edit(d=>{study(d).options[k]=x})
     else q.value=v
    }catch(e){
     q.value=v
     throw Error(label+' · '+e.message+' Kept '+v+' '+U.base(kind)+'.')
    }
   })
   continue
  }
  q.onchange=safe(()=>{
   const x=q.type==='number'?q.valueAsNumber:q.type==='checkbox'?q.checked:q.value
   if(typeof x==='number'&&!Number.isFinite(x)){q.value=v;throw Error('Enter a finite number.')}
   edit(d=>{study(d).options[k]=x})
  })
 }
 pairsEditor(parent,{part,model,study:s})
 actuator(parent,{part,model,study:s})
 surfacePressure(parent,{part,model,study:s})
 extend(parent,{part,model,study:s})
 const b=buttons()
 button(b,'Options JSON…',options,'options')
 button(b,'Duplicate',()=>edit(d=>{
  const copy=structuredClone(s);copy.id=++d.seq;copy.name=s.name+' copy';d.studies.push(copy);return copy.id
 }),'duplicate')
 button(b,'Remove',()=>{const d=P.draft(p);P.remove(d,id);set(d)},'remove')
}
// Scope conversions to the solver's scalar options. Object entries, counts,
// dimensionless values and unrelated studies keep their original controls.
const studyDimensions={
 arc:{radius:'length',loadScale:'length'},
 harmonic:{start:'frequency',end:'frequency'},
 moving:{bulk:'stress',pressure:'stress',dt:'time'},
 visco:{duration:'time'},
 thermal:{dt:'time',k:'conductivity',cp:'specificHeat',rho:'density',initial:'temperature',reference:'temperature'},
 impact:{duration:'time',maxDt:'time'},
 fsi:{length:'length',rho:'density',soundSpeed:'speed',pressure:'stress',dt:'time'},
 stability:{travel:'length'},
 calibration:{rho:'density',temperature:'temperature'}
}
function optionLabel(k){
 return ({radius:'Arc radius · mm',loadScale:'Load scale · mm',axis:'Axis · 0 X, 1 Y, 2 Z',damping:'Damping ratio',start:'Start · Hz',end:'End · Hz',bulk:'Bulk modulus · MPa',fluid:'Fluid material ID',turns:'Travel history · mm',pauseAfter:'Pause at step · 0 = off',elapsed:'Elapsed · s',rho:'Density · t/mm³',nu:'Poisson ratio',dt:'Time step · s',maxDt:'Max step · s',
  k:'Conductivity · W/m/K',cp:'Specific heat · J/kg/K',alpha:'Expansion · ppm/K',initial:'Initial · °C',
  duration:'Duration · s',penalty:'Penalty · N/mm',soundSpeed:'Sound speed · mm/s',rate:'Rate · 1/s',
  reference:'Reference · °C',temperature:'Temperature · °C',pressure:'Pressure · MPa',
  travel:'Travel · mm',length:'Length · mm',node:'Node · from 0'})[k]||k.replace(/[a-z](?=[A-Z])/g,m=>m+' ').replace(/^./,x=>x.toUpperCase())
}
// Also embedded in the preview worker. Validate the whole project, but
// return only the additions so the editor retains its immutable snapshots.
function prepareRefinement({project,id,result,options}){
 const P=GFEMProject,{study,part,model}=P.resolve(project,id)
 const {model:next,marked,affected,splitEdges}=GFEMStressRefine.refine(model,result,options)
 const draft=P.draft(project),suffix=' · refined '+(draft.seq+1)
 next.name=part.name.slice(0,240-suffix.length)+suffix
 const target=P.addModel(draft,next,'structural',{...study.options})
 const copy=P.lookup(draft.studies,target)
 copy.name=study.name.slice(0,240-suffix.length)+suffix
 P.snapshot(draft)
 return {marked,affected,splitEdges,part:draft.parts.at(-1),study:copy,seq:draft.seq}
}
function refinement(parent,result){
 const original=p,source=id,{study:s,part,model}=P.resolve(p,id)
 if(!model.elements.every(e=>e.type==='Tet4'))return
 node(parent,'h3','Adaptive refinement')
 if(s.temperature!=null||s.material!=null||s.options.pressureMaps!==undefined||part.geometry||part.bodyOf)
  return info(parent,'Use an independent Tet4 mesh without linked studies, pressure maps or geometry records.')
 if(s.loadcase!=null||p.cases.some(c=>c.part===part.id))
  return info(parent,'Refinement requires part defaults and no saved load cases on this part.')
 info(parent,'Rank elements by von Mises stress or its jump across adjacent faces. Splitting shared edges can refine additional elements. Neither ranking estimates solution error.')
 const metric=node(row(parent,'Rank by'),'select');metric.id='pjRefineMetric'
 menu(metric,[['jump','Stress jump'],['stress','Peak stress']],'jump')
 const fraction=node(row(parent,'Marked fraction'),'input')
 Object.assign(fraction,{id:'pjRefineFraction',type:'number',min:'0',max:'1',step:'any',value:'0.2'})
 const report=info(parent,'');report.id='pjRefineReport';report.setAttribute('role','status')
 const actions=node(parent,'div',null,'pjbuttons')
 let candidate,settings,pending
 const finish=()=>{
  if(!pending)return
  pending.terminate();pending=null
  cancelPreview=null;preview.disabled=false;$('cancel').hidden=true
 }
 const reset=()=>{finish();candidate=null;apply.disabled=true;report.replaceChildren()}
 const controls=()=>[metric.value,fraction.value]
 const checkCurrent=()=>{
  if(original!==p||source!==id||cache.get(source)?.result!==result||!report.isConnected||worker)
   throw Error('Study changed. Preview again on the current result.')
 }
 const ready=({part,study,seq,marked,affected,splitEdges})=>{
  checkCurrent()
  if(settings!==json(controls()))return reset()
  const draft=P.draft(p),next=part.model
  draft.parts.push(part);draft.studies.push(study);draft.seq=seq
  report.textContent=marked+' marked · '+affected+' affected · '+splitEdges+' split edges'
  kv(report,'Nodes',model.nodes.length+' → '+next.nodes.length)
  kv(report,'Elements',model.elements.length+' → '+next.elements.length)
  candidate={draft,target:study.id};apply.disabled=false
 }
 const preview=button(actions,'Preview',()=>{
  reset()
  try{
   checkCurrent()
   settings=json(controls())
   const options={metric:metric.value,fraction:fraction.valueAsNumber}
   if(model.elements.length<=1000)return ready(prepareRefinement({project:p,id,result,options}))
   const task=pending=engineWorker(`
;${prepareRefinement}
self.onmessage=({data})=>{
 try{postMessage(prepareRefinement(data))}
 catch(e){postMessage({error:e.message})}
}`)
   cancelPreview=reset;preview.disabled=true;$('cancel').hidden=false
   report.textContent='Preparing refinement…'
   task.onmessageerror=task.onerror=task.onmessage=e=>{
    if(pending!==task)return
    finish()
    try{
     if(e.type!=='message'||e.data.error)throw Error(e.data?.error||e.message||'Could not read the refinement preview.')
     ready(e.data)
    }catch(err){report.textContent=err.message}
   }
   // Leave the lazy sample tables and cached displacement data untouched.
   const fields={U:{length:result.U?.length},results:result.results?.map(r=>({peak:r?.peak})),steps:!!result.steps,transient:!!result.transient}
   task.postMessage({project:p,id,result:fields,options})
  }catch(e){finish();report.textContent=e.message}
 },'RefinePreview')
 const apply=button(actions,'Apply to copy',()=>{
  checkCurrent()
  if(!candidate||settings!==json(controls())){reset();return}
  set(candidate.draft,candidate.target)
  status('Created a refined copy. Run it to compare with the original study.')
 },'RefineApply')
 for(const ctl of [metric,fraction])ctl.oninput=ctl.onchange=reset
 reset()
}
function resultPane(parent,result){
 if(!result){info(parent,'No current result. Run this study to compute the response.');return}
 const labels={peakForce:'Peak force · N',peakDisplacement:'Peak motion · mm',peakPressure:'Peak |pressure| · MPa',
  maxEnergyError:'Relative energy error',minPressure:'Min. pressure · MPa',peakSpeed:'Peak speed · mm/s',area:'Area · mm²',
  initialEnergy:'Initial energy · N·mm',roundTrip:'Round trip · s',minDt:'Smallest step · s',impulse:'Impulse · N·s',
  angularError:'Angular error · N·mm·s',momentumError:'Momentum error · N·s',frictionLoss:'Friction loss · N·mm',
  pressureWork:'Pressure work · N·mm',frictionImpulse:'Friction impulse · N·s',peakPenetration:'Peak penetration · mm',minJ:'Min. det F'}
 node(parent,'h3',P.types[study(p).kind])
 if(result.warning)info(parent,result.warning)
 if(study(p).kind==='moving')info(parent,'Spatial convergence is unproven. In the sealed chamber, refining from 2,304 to 7,776 cells increased peak motion 14.1% and reduced time-mean pressure 28.8%. Compare in Setup → Chamber mesh.')
 if(study(p).kind==='buckling')info(parent,'At ν = 0, a 16-cell Hex8 bending test exceeded the Euler estimate by 28%. Six quadratic Hex20 cells were 0.26% below it. Small solver residuals do not rule out shear locking. Check section and length refinement.')
 if(result.checkpoint&&result.summary.paused){
  info(parent,'Paused before the end of the run. Attach the checkpoint to resume or save it in the project. Only the resumed segment has field playback.')
  button(node(parent,'div',null,'pjbuttons'),'Attach checkpoint',()=>{
   edit(d=>{
    const o=study(d).options
    o.restart=structuredClone(result.checkpoint)
    o.pauseAfter=0
   })
   status('Checkpoint attached. Save project to keep it, or Run study to resume.')
  },'restart')
 }
 if(result.summary['Boundary envelope excursion · K']>1e-8)info(parent,'The heat field left the boundary envelope. Check mesh and capacity formulation before using this result.')
 for(const [k,v] of Object.entries(result.summary))measured(parent,labels[k]||optionLabel(k),v??'Unresolved')
 if(result.reason)info(parent,result.reason)
 if(study(p).kind==='structural')refinement(parent,result)
 const {elapsed,roundTrip,stats}=cache.get(id)
 const timings=node(parent,'details');timings.id='pjPerformance'
 node(timings,'summary','Run time · '+Math.round(roundTrip)+' ms'+(stats?.reused?' · reused linear system':''))
 kv(timings,'Worker · ms',elapsed)
 kv(timings,'Startup & messaging · ms',Math.max(0,roundTrip-elapsed))
 if(stats){
  kv(timings,'Prepare · ms',stats.prepareMs)
  kv(timings,'Assemble & factor · ms',stats.buildMs)
  kv(timings,'Solve & recover · ms',stats.recoverMs)
  info(timings,stats.retained?'Subsequent load-only changes can reuse this system while the worker stays active.':'System exceeded the retention limit.')
 }
 info(timings,'Includes validation. The footer also includes preparing the first view. Worker memory is released after two idle minutes.')
 const b=node(parent,'div',null,'pjbuttons')
 button(b,'Export result JSON',()=>downloadText('study-result.json',json({project:p,study:id,result})),'export')
 if(result.balance){
  const t=result.balance
  node(parent,'h3','Final resultants')
  const triples=a=>a.map(fmt).join(' / ')
  info(parent,t.axisym?'Axial force only.':'Global X, Y, Z. Moments about '+triples(t.origin.map(x=>U.convert(x,'length')))+' '+U.unit('length')+'.')
  for(const [label,v] of Object.entries({Applied:t.applied,Support:t.support,...(t.ground?.some(x=>x)?{Ground:t.ground}:{}),Obstacle:t.obstacle,'− Inertia & damping':t.inertial,Sum:t.sum})){
   measured(parent,label+' · N',t.axisym?v[1]:v.slice(0,3),'force')
   if(!t.axisym)measured(parent,'Moment · N·mm',v.slice(3),'moment')
  }
  info(parent,t.scope)
  node(parent,'h3','Final reactions by support')
  for(const zone of result.reactionRegions.slice(0,100)){
   const v=zone.values.at(-1)
   measured(parent,zone.name+' · N',t.axisym?v[1]:v.slice(0,3),'force')
   if(!t.axisym)measured(parent,'Moment · N·mm',v.slice(3),'moment')
  }
  if(result.reactionRegions.length>100)info(parent,'Only the first 100 shown. Export all regions in JSON.')
 }
 info(parent,notes[study(p).kind])
}
let playbackFrame
function pause(){
 cancelAnimationFrame(playbackFrame);playbackFrame=null
 $('play').textContent='Play'
}
function render(){GFEMFocus.keep([$('panel'),$('tasks')],draw,$('details'))}
function draw(){
 notifyAssistant()
 cancelPreview?.()
 if(tab==='results')inspection=null
 pause()
 $('timebar').hidden=true
 const list=$('tasks'),panel=$('panel')
 panel.replaceChildren();$('probe').textContent=''
 panel.inert=!!worker
 $('name').disabled=!!worker
 $('name').value=p.name
 if(!document.getElementById('project').hidden)document.getElementById('titleContext').textContent='Project   /   '+p.name
 $('undo').disabled=!history.length
 $('add').disabled=$('run').disabled=!id||!!worker
 $('details').classList.toggle('active',tab==='details')
 $('results').classList.toggle('active',tab==='results')
 if(!id){outline.clear();$('meshStats').textContent=''}
 $('view').style.visibility=id?'visible':'hidden'
 $('fit').disabled=$('reset').disabled=!id
 if(!id){
  $('mode').hidden=true;$('mode').replaceChildren();menu($('field'),[['bc','Assignments']])
  $('mag').disabled=true
  info(panel,'Add an example, build a mesh or copy a case from Elements.')
  $('history').hidden=true;return
 }
 const ctx=P.resolve(p,id),r=cache.get(id)?.result
 if(inspection)outline.inspect(panel,inspection,ctx)
 else if(tab==='details')details(panel,ctx)
 else resultPane(panel,r)

 const fields=[]
 if(r?.cellPressure)fields.push(['fluidP','Fluid pressure'])
 if(r?.temperature)fields.push(['t','Temperature'])
 if(r?.U)fields.push(['u',r.modes||r.modal?'Mode shape':'Displacement'])
 if(r?.results?.some(v=>v.peak!=null))fields.push(['vm','Peak von Mises'])
 fields.push(['bc','Assignments'])
 menu($('field'),fields,tab==='details'?'bc':undefined)
 const modes=r?.modes??r?.modal?.modes
 $('mode').hidden=!modes
 if(modes)menu($('mode'),modes.map((x,i)=>[i,'Mode '+(i+1)+(x.frequency?' · '+fmt(x.frequency)+' Hz':x.multiplier?' · ×'+fmt(x.multiplier):'')]))
 const m=ctx.model,top=P.display(ctx.part)
 outline.render({p,id,fields,tab,inspection,cache})
 $('meshStats').textContent=m.nodes.length.toLocaleString('en-US')+' nodes    /    '+m.elements.length.toLocaleString('en-US')+' elements'
 const timeline=r?.timeline||[],slider=$('time')
 const final=timeline.length?timeline.length-1:0
 slider.max=final;slider.value=r?.initialFrame??final
 const tempLimits=timeline[0]?.temperature?[
  Math.min(...timeline.map(v=>Math.min(...v.temperature))),
  Math.max(...timeline.map(v=>Math.max(...v.temperature)))]:null
 const pLimits=r?.cellPressure?[Infinity,-Infinity]:null
 if(pLimits)for(const f of [r,...timeline])for(const v of f.cellPressure){
  if(v==null)continue
  pLimits[0]=Math.min(pLimits[0],v);pLimits[1]=Math.max(pLimits[1],v)
 }
 let mark=()=>{}
 function map(){
  $('probe').textContent=''
  const field=$('field').value
  let v=null
  if(field==='t')v={field:r.temperature,fieldLabel:'Temperature (°C)',U:m.nodes.map(()=>[0,0,0])}
  else if(field!=='bc'&&modes){
   const row=modes[+$('mode').value]
   v={U:row.U,modal:true}
  }else if(field!=='bc')v=field==='u'&&gfemCanScaleLoad(ctx,r)?{...r,liveLoad:true}:r
  const f=timeline[+slider.value]
  const active=tab==='results'&&f&&(field==='t'?!!f.temperature:['u','fluidP'].includes(field)&&!!f.U)
  $('timebar').hidden=!active
  if(active){
   if(field==='t'){v.field=f.temperature;v.fieldLimits=tempLimits}
   else v={U:f.U,steps:{frames:timeline},...(field==='fluidP'?{cellPressure:f.cellPressure,fieldLimits:pLimits}:{})}
   v.mediaHistory={frames:timeline,index:+slider.value,axis:r.abscissa||'Time · s'}
   $('at').textContent=(r.abscissa||'Time · s')+'   '+fmt(f.at)
  }
  $('quantity').value=field==='t'?'u':field
  $('mag').disabled=!!modes||field==='bc'||field==='t'
  let visible=m
  if(field==='bc'&&ctx.study.kind==='structural'&&Array.isArray(ctx.study.options.pressureMaps)){
   const marks=ctx.study.options.pressureMaps.filter(q=>q&&Object.hasOwn(m.groups||{},q.group))
   visible={...m,loads:[...m.loads,...marks.map(q=>({kind:'pressure',group:q.group}))]}
  }
  view.data(visible,top,v,-1,field==='bc'?inspection?.scope:null)
  outline.select(inspection,tab,field)
  mark()
 }
 $('field').onchange=()=>{pause();if(inspection||tab==='details'&&$('field').value!=='bc'){
   const field=$('field').value
   chooseField(field)
  }else map()};$('mode').onchange=map
 slider.oninput=()=>{pause();map()}
 $('play').onclick=()=>{
  if(playbackFrame!=null)return pause()
  if(+slider.value===final)slider.value=0
  map();$('play').textContent='Pause'
  const start=timeline[+slider.value].at,span=timeline[final].at-timeline[0].at
  let last=performance.now(),elapsed=0
  function tick(now){
   if(document.getElementById('project').hidden)return pause()
   // Accumulate display time so a speed change never shifts earlier samples.
   // Hold the saved field until the next abscissa, even for irregular steps.
   elapsed+=Math.max(0,now-last)*Number($('speed').value)
   last=Math.max(last,now)
   const at=start+span*elapsed/3000
   let i=+slider.value
   while(i<final&&timeline[i+1].at<=at)i++
   if(i!==+slider.value){slider.value=i;map()}
   if(i===final)return pause()
   playbackFrame=requestAnimationFrame(tick)
  }
  playbackFrame=requestAnimationFrame(tick)
 }
 // Use true scale for large physical motion, independent of modal scaling.
 if(['impact','stability','solidPath','arc'].includes(ctx.study.kind))$('mag').value='1'
 map()
 const series=Object.entries(r?.curves||{}).filter(([,pts])=>pts.length>1)
 $('history').hidden=!series.length||tab!=='results'
 if(series.length){
  menu($('curve'),series.map(([k])=>[k,U.title(k)]))
  $('curve').onchange=()=>{
   const k=$('curve').value,curve=r.curves[k]
   const at=i=>r.curveAxes?.[k]&&r.abscissa==='Increment'?i:curve[i][0]
   const nearest=(xs,value)=>{
    let best=0
    for(let i=1;i<xs.length;i++)if(Math.abs(xs[i]-value)<Math.abs(xs[best]-value))best=i
    return best
   }
   const abscissa=curve.map((_,i)=>at(i)),times=timeline.map(f=>f.at)
   const index=times.map(x=>nearest(abscissa,x))
   mark=()=>{
    const active=!$('timebar').hidden
    $('plot').title=active?'Click the curve to show the nearest saved frame.':'Move across the curve for values.'
    chart.mark(active?index[+slider.value]:undefined)
   }
   const axis=r.curveAxes?.[k]||r.abscissa||'Time · s',dx=U.dimension(axis),dy=U.dimension(k)
   const plot=(U.title(axis)!==axis||U.title(k)!==k)?
    curve.map(([x,y])=>[dx?U.convert(x,dx):x,dy&&Number.isFinite(y)?U.convert(y,dy):y]):curve
   chart(plot,U.title(axis),i=>{
    if(i==null||$('timebar').hidden)return
    const x=at(i)
    if(x<times[0]||x>times.at(-1))return status('No saved field frame in that interval.')
    slider.value=nearest(times,x)
    pause();map()
   })
   mark()
  }
  $('curve').onchange()
 }
 if(ctx.part.id!==visiblePart||visibleNodes!==m.nodes&&json(visibleNodes)!==json(m.nodes))view.reset()
 visibleNodes=m.nodes;visiblePart=ctx.part.id
}
function engineWorker(script){
 const url=URL.createObjectURL(new Blob([document.getElementById('elengine').textContent,script],{type:'application/javascript'}))
 try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
function run(){
 stop()
 const current=id,started=performance.now(),hadResult=cache.has(id)
 cache.delete(id)
 if(idle){
  clearTimeout(retire);worker=idle;idle=null
 }else{
  worker=engineWorker(`
;const runner=GFEMProject.runner()
self.onmessage=({data})=>{
 try{
  const start=performance.now()
  const result=runner.execute(data.p,data.id)
  const elapsed=performance.now()-start,packed=GFEMTransfer.pack(result)
  postMessage({result,elapsed,stats:runner.stats,...packed},packed.values?[packed.blocks.buffer,packed.values.buffer]:[])
 }catch(err){postMessage({error:err.message})}
}`)
 }
 const task=worker
 const failed=msg=>{stop();tab='details';render();status('Study failed. '+msg,true)}
 task.onmessageerror=task.onerror=e=>{if(worker===task)failed(e.message||'Could not read the worker result.')}
 task.onmessage=({data})=>{
  if(task!==worker||current!==id)return
  if(data.error)return failed(data.error)
  const received=performance.now()
  idle=task;worker=null
  task.onmessage=null
  task.onmessageerror=task.onerror=()=>{if(idle===task)release()}
  if(data.stats?.retained===false)release()
  else retire=setTimeout(release,120000)
  stop()
  const result=GFEMTransfer.restore(data)
  cache.set(id,{result,elapsed:data.elapsed,roundTrip:received-started,stats:data.stats})
  if(cache.size>8)cache.delete(cache.keys().next().value)
  tab='results';render()
  if(initialStress){
   initialStress=false
   if($('field').querySelector('option[value=vm]')){
    $('field').value='vm'
    $('field').onchange()
   }
  }
  const missed=result.summary.converged===false
  const excursion=result.summary['Boundary envelope excursion · K']>1e-8
  if(result.summary.paused)return status('Paused at step '+result.summary.steps+' · Attach the checkpoint to resume.')
  if(result.warning)return status(result.warning,true)
  const timing=' · '+Math.round(performance.now()-started)+' ms'+(data.stats?.reused?' · Reused linear system':'')
  if(document.documentElement.dataset.startMedia==='yes'&&document.querySelector('#pages .on').dataset.page==='project'&&document.getElementById('gfemSubpages').hidden){
   document.documentElement.dataset.startMedia='ready'
   document.getElementById('mediaOpen').click()
  }
  status(missed?'Refinement target missed. '+result.reason:excursion?'Thermal solution exceeds the boundary envelope. Refine the mesh and review the capacity formulation.':'Computed '+study(p).name+timing,missed||excursion)
 }
 try{task.postMessage({p:P.inputs(p,id),id})}catch(e){return failed(e.message)}
 if(hadResult)render()
 else{
  // The displayed mesh and controls are unchanged. Avoid another skin
  // upload and a DOM rebuild while the worker starts.
  pause();$('panel').inert=true
  $('name').disabled=$('add').disabled=$('run').disabled=true
 }
 $('cancel').hidden=false;status('Running '+study(p).name+'…')
}
const services={node,button,dialog,info,row,status,safe,edit,pick,get:()=>({p,id}),set}
function chooseField(field){
 inspection=null
 const next=field==='bc'?'details':'results'
 if(tab!==next||!$('panel').querySelector('#pjPerformance')){tab=next;render()}
 $('field').value=field
 $('field').onchange()
}
const outline=projectOutline({...services,kv,measured,selectObject(obj){
 if(worker)return status('Wait for the study or cancel it to inspect inputs.')
 for(const pane of $('work').querySelectorAll('.viewOptions:not([hidden])'))pane.closeDock()
 inspection=obj;tab='details';render()
},chooseField,selectStudy(n){
 tab=cache.has(n)?'results':'details';pick(n)
},toElements(){
 const ctx=P.resolve(p,id)
 owner={partId:ctx.part.id,study:id,key:p}
 projectEditor.open(ctx.model,owner)
}})
const geometry=projectGeometry(services)
const extend=projectData(services),pairsEditor=projectContact(services),actuator=projectActuator(services),surfacePressure=projectPressure(services)
// Redraw only the readouts. Keep the selected time, camera, field and factor.
$('Units').value='base'
$('Units').onchange=safe(()=>{
 U.set($('Units').value)
 if(!view||!id)return
 const panel=$('panel'),top=panel.scrollTop
 if(tab==='results'||inspection){
  cancelPreview?.()
  panel.replaceChildren()
  if(inspection)outline.inspect(panel,inspection,P.resolve(p,id))
  else resultPane(panel,cache.get(id)?.result)
  panel.scrollTop=top
 }
 if(!$('history').hidden){
  for(const option of $('curve').options)option.text=U.title(option.value)
  $('curve').onchange()
 }
 $('probe').textContent=''
 view.refreshUnits()
})
$('run').onclick=safe(run)
$('cancel').onclick=()=>{
 if(cancelPreview){stop();return status('Refinement preview cancelled.')}
 stop();render();status('Study cancelled.')
}
$('name').onchange=safe(()=>edit(d=>{d.name=$('name').value.trim()}))
for(const key of ['details','results'])$(key).onclick=()=>{inspection=null;tab=key;render()}
document.getElementById('project').addEventListener('gfem:open-example',safe(()=>edit(d=>addExample(d,examples.value))))
$('add').onclick=safe(()=>edit(d=>{
 const s=study(d),k=$('type').value
 const idx=P.addStudy(d,s.part,k,P.types[k],P.example(k).options)
 const linked=P.lookup(d.studies,idx)
 linked.loadcase=s.loadcase
 if(k==='structural'&&s.kind==='thermal')linked.temperature=s.id
 if(k==='structural'&&s.kind==='calibration')linked.material=s.id
 return idx
}))
$('undo').onclick=safe(()=>{const [old,k,previous]=history.pop();set(old,k,false,previous!==docKey);status('Restored previous inputs.')})
$('new').onclick=safe(()=>set(P.empty(),null,true,true))
$('build').onclick=safe(()=>geometry.build())
$('take').onclick=safe(()=>{const m=projectEditor.take();edit(d=>P.addModel(d,m))})
$('save').onclick=()=>{const s=json(p);downloadText('gfem-project.json',s);autosave.exported(s)}
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const f=e.target.files[0],original=p
 if(!f)return
 try{
  if(f.size>32*1024*1024)throw Error('Maximum file size is 32 MiB.')
  const input=P.parse(await f.text())
  if(p!==original)throw Error('Project changed. Open the file again.')
  set(input,undefined,true,true)
 }catch(err){status('Open failed. '+err.message,true)}
 e.target.value=''
}
function readForAssistant(){
 if(!p||!view)return null
 docKey??=crypto.randomUUID()
 const selection=inspection&&inspection.key!=='pick'?{
  key:inspection.key,label:inspection.label,
  group:inspection.value?.group??(inspection.key.startsWith('region:')?inspection.key.slice(7):undefined)
 }:null
 return {document:docKey,revision,project:p,studyId:id??null,selection,busy:!!(worker||cancelPreview||autosave.loading),
  dirty:!!$('dialog')||$('name').value!==p.name||!!globalThis.projectEditor?.hasPendingLink?.(p)}
}
function studioTarget(){
 if(!view){
  if(rotorDemo||adaptiveDemo)throw Error('Open Project and finish the demo first.')
  open()
 }
 const source=readForAssistant()
 if(source.dirty||source.busy)throw Error('Finish the active Project edit or study first.')
 if(autosave.loading)throw Error('The saved Project is still loading. Try again in a moment.')
 if(autosave.stale())throw Error('Saved Project changed in another window. Reload before replacing it.')
 return {document:source.document,revision,name:p.name,count:p.studies.length}
}
globalThis.GFEMStudioProject=Object.freeze({
 read:studioTarget,
 preview:geometry.draw,
 replace(target,model){
  const current=studioTarget()
  if(current.document!==target.document||current.revision!==target.revision)throw Error('Project changed. Review the mesh again.')
  const next=P.empty('Studio · Hex8')
  set(next,P.addModel(next,model),true,true)
  document.querySelector('[data-page=project]').click()
  status('Imported approximate mesh. Verify connectivity and assign supports and loads in Elements.')
 }
})
globalThis.GFEMAgentProject=Object.freeze({
 read:readForAssistant,
 result(studyId){return cache.get(studyId)?.result??null},
 commit(documentId,baseRevision,candidate,target){
  const source=readForAssistant()
  if(!source||source.document!==documentId||revision!==baseRevision)throw Error('Project changed. Review a fresh proposal.')
  if(source.dirty||source.busy)throw Error('Finish the active edit or study before applying changes.')
  if(target!=null)P.resolve(candidate,target)
  set(candidate,target)
  status(autosave.ok?'Applied reviewed inputs. Use Undo to restore them.':'Applied in memory. Save Project to keep your changes.')
 },
 focus(studyId,group){
  const source=readForAssistant()
  if(!source||source.dirty||source.busy||id!==studyId||!$('work').getClientRects().length)
   throw Error('Show the requested study in Project and finish any active edit first.')
  const {model}=P.resolve(p,id)
  if(typeof group!=='string'||!Object.hasOwn(model.groups??{},group))throw Error('Unknown region.')
  inspection={key:'region:'+group,label:group,scope:outline.assignmentScope(model,{group})}
  tab='details';render()
 }
})
globalThis.GFEMPrintSources.project=()=>{
 if(!p||!id)throw Error('Open a study in Project first.')
 const ctx=P.resolve(p,id)
 return {...elementSkin(ctx.model),name:ctx.part.name||ctx.model.name||'Project part'}
}
globalThis.toProject=(m,token)=>{
 const jump=()=>document.querySelector('[data-page=project]').click()
 if(!p)jump()
 if(token){
  if(token!==owner||token.key!==p)throw Error('Project changed. Use Project → From Elements to keep this copy as a separate mesh.')
  edit(d=>{
   const {part,study}=P.resolve(d,token.study)
   const base=part.model
   const updated=structuredClone(m)
   if(study.loadcase!=null){
    const ci=d.cases.findIndex(c=>c.id===study.loadcase)
    const c=d.cases[ci]={...d.cases[ci]}
    for(const k of ['loads','supports','gravity']){
     if(k in m)c[k]=m[k]
     else delete c[k]
     if(k in base)updated[k]=base[k]
     else delete updated[k]
    }
   }
   P.replace(d,token.study,updated)
   return token.study
  })
  token.key=p
 }else edit(d=>P.addModel(d,m))
 jump()
 status(token?'Updated linked project inputs. Dependent results invalidated.':'Added a copy of the Elements case.')
}
document.querySelector('[data-page=project]').addEventListener('click',safe(open))
if(rotorDemo||adaptiveDemo)window.addEventListener('load',()=>document.querySelector('[data-page=project]').click(),{once:true})
for(const [id,i] of Object.entries({open:'open',save:'save',run:'solve',fit:'fit',reset:'iso',build:'mesh'}))
 $(id).insertAdjacentHTML('afterbegin',icon(i,16))
})()
