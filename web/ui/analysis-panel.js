;(()=>{
'use strict'
// Keep inactive alternatives out of the solver contract, but restore them on a round trip.
const drafts=new WeakMap()
function draft(obj){
 if(!drafts.has(obj))drafts.set(obj,{})
 return drafts.get(obj)
}
globalThis.analysisPanel=function({model,top,p,data,list,cap,label,input,make,changed,props,conditions,kv}){
 const state=draft(model),mat=draft(data)
 const box=make(p,'details'),mode=model.modal?'modal':model.steps?'steps':model.transient?'transient':'static'
 const modes={static:'Static',steps:'Stepped',transient:'Transient',modal:'Natural frequencies'}
 const summary=make(box,'summary','Advanced analysis · '+modes[mode],'ecap')
 summary.style.cursor='pointer'
 box.open=!!state.open
 box.ontoggle=()=>{if(box.isConnected)state.open=box.open}
 const refresh=()=>{state.open=true;props();changed()}
 const hint=text=>make(box,'small',text)
 const field=(obj,key,title,fallback,valid=()=>true,optional=false)=>{
  const value=()=>obj[key]??fallback
  return input(label(box,title),value(),a=>{
   if(optional&&!a.value){delete obj[key];changed();return}
   const v=a.valueAsNumber
   if(!Number.isFinite(v)||!valid(v)){
    a.value=value();a.setCustomValidity('Check the allowed range. Previous value restored.')
    a.reportValidity();a.setCustomValidity('');return
   }
   obj[key]=v;changed()
  })
 }
 const positive=v=>v>0,nonnegative=v=>v>=0
 const base=model.props??{},isBase=data===model.props
 const cells=top.cells.map(({e,t,dofs})=>{
  const named=e.material==null?undefined:model.materials?.[e.material]
  return {e,t,dofs,named,pr:{...base,...named,...e.props}}
 })
 const scope=cells.filter(c=>isBase||c.named===data)
 const overrides=keys=>scope.some(({e,named})=>keys.some(k=>e.props?.[k]!=null||(isBase?named:base)?.[k]!=null))
 const nonlinear=cells.some(({pr})=>pr.plastic||pr.hyperelastic||pr.interface)
 const steppedOnly=model.obstacles?.length||nonlinear
 const hard=!!model.contact,loads=model.loads??[]
 function restore(key,defaults){
  const settings=state[key]??defaults
  // A load may move or be deleted while the other analysis is active.
  // Match by object identity so a new load cannot inherit an old curve.
  const paths=draft(settings).paths
  if(paths){
   const rows=model.loads.map(load=>paths.get(load)??null)
   if(rows.some(Boolean))settings.loadFactors=rows
   else delete settings.loadFactors
   delete draft(settings).paths
  }
  return settings
 }
 const restoreSteps=()=>restore('steps',{factors:[.25,.5,.75,1]})
 const dynamicOnly=cells.some(({pr})=>pr.viscosity)
 const massive=c=>!['Ground1','Spring2','Bushing2'].includes(c.e.type)
 const ensureDensity=()=>{
  if(cells.some(c=>massive(c)&&c.pr.rho==null)){
   model.props??={};model.props.rho=7.85e-9;state.defaultRho=true
  }
 }
 const available=Object.entries(modes).filter(([k])=>k===mode||
  ((!hard||k==='steps')&&(!steppedOnly||k==='steps'||k==='transient')&&(k!=='modal'||!cells.some(c=>c.pr.eigen))&&
   (!dynamicOnly||k==='transient')&&(!model.inertia||model.gravity||state.forcing?.gravity||k==='transient'||k==='modal')))
 list(box,'Analysis',available,mode,k=>{
  if(k===mode)return
  if(mode!=='static'){
   const settings=state[mode]=model[mode]
   if(settings.loadFactors)draft(settings).paths=new Map(loads.map((load,i)=>[load,settings.loadFactors[i]]))
   delete model[mode]
  }
  if(mode==='modal'&&state.forcing){
   Object.assign(model,state.forcing)
   delete state.forcing
  }
  if(k==='modal'){
   state.forcing={loads:model.loads}
   for(const key of ['gravity','solver'])if(model[key]!==undefined){
    state.forcing[key]=model[key]
    delete model[key]
   }
   model.loads=[]
   model.modal=state.modal??{count:1}
   ensureDensity()
  }else if(k==='transient'){
   model.transient=restore('transient',{dt:0.0001,factors:[0,1,1,1,1,1]})
   ensureDensity()
  }else if(k==='steps')model.steps=restoreSteps()
  conditions()
  refresh()
 }).disabled=available.length===1
 if(hard)hint('Hard contact requires stepped analysis with linear materials. Switch to penalty contact for other analyses.')
 else if(steppedOnly)hint('Nonlinear laws and contact require stepped or transient analysis.')
 if(dynamicOnly)hint('Viscous connectors require transient analysis.')
 if(model.inertia&&!model.gravity)hint('Nodal inertia requires modal analysis, transient analysis or gravity.')
 if(state.steps||state.transient||mat.plastic||mat.section||mat.rect||state.gravity)
  hint('Switch back to restore previous settings in this editor. Only active settings are saved.')
 if(mode==='modal'){
  field(model.modal,'count','Modes to return','',v=>Number.isInteger(v)&&v>0&&v<=32)
  hint('Up to 256 free DOFs and 32 modes. All prescribed motions must be zero. Loads and gravity are inactive. Switch back before saving to retain those assignments.')
 }
 if(mode==='steps'||mode==='transient'){
  const settings=model[mode],dynamic=mode==='transient'
  if(dynamic)field(settings,'dt','Time step · s',null,positive)
  const history=(key,title,placeholder,i)=>{
   const read=()=>i==null?settings[key]:settings[key]?.[i]
   const a=make(label(box,title),'input')
   a.value=Array.isArray(read())?read().join(', '):''
   a.placeholder=placeholder
   a.oninput=()=>a.setCustomValidity('')
   a.onchange=()=>{
    const raw=a.value.trim()
    if(!raw&&key==='supportFactors'){delete settings[key];changed();return}
    const values=!raw&&i!=null?null:raw.split(/\s*,\s*|\s+/).map(s=>s?Number(s):NaN)
    if(values&&(values.length<(dynamic?2:1)||values.length>10001||!values.every(Number.isFinite)||
     (i!=null&&values.length!==settings.factors.length))){
     a.value=read()?.join?.(', ')??''
     a.setCustomValidity('Enter '+(i!=null?settings.factors.length:(dynamic?'2':'1')+' to 10001')+' numeric factors. Previous values restored.')
     a.reportValidity();a.setCustomValidity('');return
    }
    if(i==null)settings[key]=values
    else{
     const paths=settings.loadFactors??loads.map(()=>null)
     paths[i]=values
     if(paths.some(Boolean))settings.loadFactors=paths
     else delete settings.loadFactors
    }
    changed()
   }
  }
  history('factors','Load factors','0, 0.5, 1')
  history('supportFactors','Support factors',dynamic?'Constant · 1':'Follow loads')
  hint('Separate factors with commas. Match both lengths or leave supports blank. '+(dynamic?'First value at t = 0. Blank supports stay at full value.':'Blank supports follow load factors.'))
  if(loads.length){
   cap(box,'Individual load factors')
   hint('Leave blank to follow the common load factors. Overrides need one value per frame.')
   loads.forEach((load,i)=>history('loadFactors','Load '+(i+1)+' · '+(load.group??load.kind),'Common',i))
  }
  if(dynamic){
   field(settings,'alpha','Mass damping · 1/s',0,nonnegative)
   field(settings,'beta','Stiffness damping · s',0,nonnegative)
   hint('Check time step and density before solving. Every free degree of freedom needs inertia.')
  }else if(settings.restart)hint('Restart active. Changes outside the factor histories may invalidate the checkpoint.')
 }
 if(scope.some(massive))field(data,'rho','Density · t/mm³',base.rho,nonnegative)
 if(state.defaultRho)hint('Missing densities defaulted to 7.85e−9 t/mm³ (steel). Verify for your materials.')
 list(box,'Gravity',[['off','Off'],['on','On']],model.gravity?'on':'off',v=>{
  if(v==='on'){model.gravity=state.gravity??[0,-9810,0];ensureDensity()}
  else {state.gravity=model.gravity;delete model.gravity}
  refresh()
 }).disabled=mode==='modal'||!!model.inertia&&mode!=='transient'
 if(model.gravity){
  const row=make(box,'div','','ehoriz')
  const axes=top.cells[0].mode===3?['Radial','Axial','Z']:['X','Y','Z']
  axes.forEach((name,j)=>{
   const ctl=input(make(row,'label',name),model.gravity[j],a=>{
    if(!Number.isFinite(a.valueAsNumber)){a.value=model.gravity[j];return}
    model.gravity[j]=a.valueAsNumber;changed()
   })
   ctl.disabled=!model.gravity[j]&&cells.every(c=>!c.dofs.includes(j))
  })
  hint('Body acceleration in mm/s². Use zero on inactive axes.')
 }
 if(scope.length&&scope.every(c=>c.t.dim===3&&c.e.type!=='Hex8I')){
  cap(box,'Solid material')
  const law=data.plastic?'plastic':data.hyperelastic?'hyperelastic':'elastic'
  const blocked=overrides(['plastic','hyperelastic','mixed','orthotropic'])||data.orthotropic
  const eligible=mode!=='modal'&&!blocked&&!hard&&!dynamicOnly&&
   !scope.some(c=>c.pr.bbar||c.pr.eigen||c.pr.mixed)
  if(blocked)hint('Inherited, per-element or orthotropic laws are configured in JSON.')
  else{
   list(box,'Material law',[['elastic','Isotropic'],['plastic','J2 plasticity'],...(model.obstacles?.length?[]:[['hyperelastic','Neo-Hookean']])],law,k=>{
    if(data.plastic)mat.plastic=data.plastic
    delete data.plastic;delete data.hyperelastic
    if(k==='plastic')data.plastic=mat.plastic??{yield:250,H:1000}
    if(k==='hyperelastic')data.hyperelastic=true
    if(k!=='elastic'&&!model.transient)model.steps??=restoreSteps()
    refresh()
   }).disabled=!eligible&&law==='elastic'
   hint(eligible?'Nonlinear materials activate stepped analysis unless a transient history is active.':'Nonlinear laws need compatible steps, zero free strain, pointwise volume strain and no mixed pressure.')
   if(scope.every(c=>c.e.type==='Hex27')){
    list(box,'Pressure',[['off','Displacement only'],['on','Mixed · Hex27']],data.mixed?'on':'off',v=>{
     if(v==='on')data.mixed=true;else delete data.mixed
     refresh()
    }).disabled=law!=='elastic'
   }
  }
  if(data.plastic){
   field(data.plastic,'yield','Yield stress · MPa',null,positive)
   field(data.plastic,'H','Isotropic H · MPa',0,nonnegative)
   field(data.plastic,'C','Kinematic C · MPa',0,nonnegative)
   hint('H expands the yield surface. C translates it during plastic flow and affects yielding after reversal.')
  }
 }
 if(scope.length&&scope.every(c=>['Beam2','BeamT2','Frame2'].includes(c.e.type))){
  cap(box,'Beam section')
  if(overrides(['section','width','height']))hint('Edit inherited or per-element sections in JSON.')
  else{
   list(box,'Shape',[['rect','Rectangle'],['circle','Circle / tube']],data.section?'circle':'rect',v=>{
    if(v==='circle'){
     mat.rect={width:data.width??10,height:data.height??10}
     data.section=mat.section??{kind:'circle',diameter:mat.rect.width}
     delete data.width;delete data.height
    }else{
     mat.section=data.section
     Object.assign(data,mat.rect??{width:data.section.diameter,height:data.section.diameter})
     delete data.section
    }
    refresh()
   })
   if(data.section){
    field(data.section,'diameter','Outer Ø · mm',null,v=>v>(data.section.inner??0))
    field(data.section,'inner','Inner Ø · mm',0,v=>v>=0&&v<data.section.diameter)
    hint('Use zero inner diameter for a solid circle.')
   }else{
    if(data.width==null)field(data,'width','Width · mm',10,positive)
    if(data.height==null)field(data,'height','Height · mm',10,positive)
   }
  }
 }
 if(model.obstacles?.length){
  cap(box,'Contact')
  const eligible=mode==='steps'&&!nonlinear&&Object.keys(model.steps).every(k=>['factors','supportFactors','loadFactors'].includes(k))
  list(box,'Method',[['penalty','Penalty'],['hard','Hard contact']],hard?'hard':'penalty',k=>{
   if(k==='hard'){
    if(!eligible)return
    model.contact=state.contact??{method:'hard',tolerance:1e-8}
   }else{
    state.contact=model.contact
    delete model.contact
    for(const o of model.obstacles)if(o.penalty==null){o.penalty=20000;state.defaultPenalty=true}
   }
   refresh()
  }).disabled=!hard&&!eligible
  if(hard){
   field(model.contact,'tolerance','Gap tolerance · mm',1e-8,positive)
   field(model.contact,'friction','Friction · 0–2',0,v=>v>=0&&v<=2,true)
  }else if(!eligible)hint('Hard contact needs stepped linear materials without a restart or custom Newton settings.')
  if(!hard&&state.defaultPenalty)hint('Missing penalties defaulted to 20000 N/mm³. Verify before solving.')
 }
 model.obstacles?.forEach((o,i)=>{
  if(!o)return
  cap(box,'Obstacle '+(i+1)+' · '+o.group)
  if(o.kind==='pin'){
   field(o,'radius','Pin radius · mm',null,positive)
   field(o,'boreRadius','Bore radius · mm',null,positive,true)
   hint('Leave blank for mesh gaps. A nominal radius must match all bore nodes.')
  }
  if(!hard)field(o,'penalty','Penalty · N/mm³',null,positive)
 })
}
})()
