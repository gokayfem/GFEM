;(()=>{
'use strict'
const get=id=>document.getElementById('geo'+id)
const root=document.getElementById('geometry'),examples=GFEMGeometryExamples
const format=n=>Number(n.toPrecision(5)).toLocaleString('en-US',{maximumSignificantDigits:5})
const label=key=>Array.from(get('Kind').options).find(o=>o.value===key)?.textContent||key
const title=r=>r.name||label(r.kind)
const history=[],future=[]
let view,current,draft,pending,dirty=false,version=0
function status(message,bad=false){
 get('Status').textContent=message
 get('Status').style.color=bad?'#a2351c':''
 get('Error').textContent=bad?message:''
}
function attempt(fn){
 try{return fn()}catch(e){status(e.message,true)}
}
function state(recipe,key){
 const scene=GFEMScene.normalize(recipe)
 scene.active??=0
 const mesh=GFEMScene.build(scene)
 return {recipe,scene,key:key||scene.objects[scene.active].recipe.kind,mesh}
}
const starter=new WeakSet()
const stage=root.querySelector('.gg-stage')
const panels=[...root.querySelectorAll('[data-panel]')]
let panel='Shape',solo=false
function isolation(fit){
 const {mesh,scene}=pending||current
 const range=mesh.ranges[scene.active]
 const available=!!range?.faceCount&&mesh.ranges.filter(Boolean).length>1&&!pending
 if(!available)solo=false
 get('Solo').disabled=!available
 get('Solo').setAttribute('aria-pressed',String(solo))
 get('Isolated').hidden=!solo
 view.isolate(solo?range:null,fit)
}
function show(name){
 panel=name
 for(const btn of panels){
  const active=btn.dataset.panel===name
  btn.setAttribute('aria-pressed',String(active))
  get(btn.dataset.panel).hidden=!active
 }
 root.querySelector('.gg-apply').hidden=name!=='Shape'
 if(name!=='Shape')globalThis['renderStudio'+name](get(name),api)
}
for(const btn of panels)btn.onclick=()=>attempt(()=>{
 if(dirty)guard()
 root.querySelector('.gg-scroll').scrollTop=0
 show(btn.dataset.panel)
})
const api={
 read(){
  const {scene,mesh}=pending||current
  return {scene,mesh,view,solo,canvas:get('Canvas'),locked:dirty||!!pending,version}
 },
 tool:()=>get('Tool').value,
 guard,status,
 commit(scene,keep=true){guard();install(state(structuredClone(scene)),keep)},
 select(index){
  guard()
  starter.delete(current.scene)
  if(index===current.scene.active)return
  const scene={...current.scene,active:index}
  if(!Number.isInteger(index)||!scene.objects[index])throw Error('Choose an object.')
  current={...current,scene,recipe:scene,key:scene.objects[index].recipe.kind}
  load(true,true)
 }
}
function replaceActive(recipe,key){
 if(current.recipe.kind!=='scene')return state(recipe,key)
 const scene=structuredClone(current.scene)
 scene.objects[scene.active].recipe=recipe
 return state(scene,key)
}
function refresh(keep=false,selectionOnly=false){
 const item=pending||current
 const {recipe,mesh}=item,{report,vertices,triangles,lines,dimensions}=mesh
 const reset=solo&&(!keep||pending||!item.mesh.ranges[item.scene.active])
 if(reset)solo=false
 if(!selectionOnly)view.set(mesh,keep,true)
 if(selectionOnly&&!solo)view.flash(mesh.ranges[item.scene.active])
 isolation(!!reset||solo&&selectionOnly)
 show(panel)
 get('Label').textContent=(pending?'Preview · ':'')+(item.scene.name&&!item.scene.active?item.scene.name:title(draft))+(item.scene.objects.length>1?' · '+item.scene.objects.length+' objects':'')
 get('Size').classList.toggle('gs-scene-size',item.scene.objects.length>1)
 get('Size').textContent=dimensions.map(format).join(' × ')+' mm'
 get('Stats').textContent=vertices.length.toLocaleString('en-US')+' vertices · '+(lines?lines.length+' segments':triangles.length.toLocaleString('en-US')+' triangles')
 const stats=get('Metrics')
 stats.replaceChildren()
 function metric(name,value){
  const el=document.createElement('span'),b=document.createElement('b')
  b.textContent=value;el.append(name,b);stats.append(el)
 }
 if(report){
  metric('Topology',report.ok?report.components>1?'Closed shells':'Closed':'Review')
  metric('Open edges',report.openEdges)
  metric('Shells',report.components)
  metric('Area',format(report.area)+' mm²')
  if(report.ok)metric(report.components>1?'Summed volume':'Volume',format(report.volume)+' mm³')
 }else{
  const length=lines.reduce((sum,[a,b])=>sum+Math.hypot(...vertices[a].map((x,i)=>x-vertices[b][i])),0)
  metric('Path length',format(length)+' mm')
  metric('Control points',draft.points.length)
 }
 window.dispatchEvent(new Event('gfem:geometry'))
 get('Review').hidden=!pending
 get('Summary').textContent=pending?'OMP preview · '+title(recipe):''
 get('Advanced').open=false
 get('Name').disabled=!!pending
 get('Recipe').readOnly=!!pending
 get('Reset').disabled=get('Build').disabled=!!pending
 get('Undo').disabled=!!pending||!history.length
 get('Redo').disabled=!!pending||!future.length
 for(const id of ['Kind','New','Save','Open','OBJ','STL','Print','FEA','Tool'])get(id).disabled=!!pending
 get('Combine').disabled=get('GLB').disabled=get('FEA').disabled=!!pending||!!lines
 get('STL').disabled=!!pending||!report?.ok
 get('Print').disabled=!!pending||!!lines
 status(report&&!report.ok?report.errors.join(' '):pending?'Review the proposed geometry before accepting.':lines?'Edit the path or use it for a sweep.':report.warnings.join(' ')||'Topology checked · Use Print to inspect intersections and wall thickness.')
}
function syncJSON(){
 get('Recipe').value=JSON.stringify(draft,null,draft.kind==='mesh'?0:2)
}
function changed(){
 dirty=true;version++;window.dispatchEvent(new Event('gfem:geometry'))
 status('Draft edited · Update geometry to rebuild the preview.')
}
function editor(){
 get('Name').value=draft.name||''
 get('Name').placeholder=label(draft.kind)
 const parent=get('Params')
 parent.replaceChildren()
 const fields=document.createElement('div')
 parent.append(fields)
 geometryEditor(fields,draft,()=>{changed();syncJSON()},!!pending)
 if(['bezier','spline'].includes(draft.kind)){
  const btn=document.createElement('button')
  btn.textContent='Sweep this path'
  btn.disabled=!!pending
  btn.onclick=()=>attempt(()=>install(replaceActive({...structuredClone(examples.sweep),points:draft.points,segments:draft.segments,curve:draft.kind})))
  parent.append(btn)
 }
}
function structuredControls(enabled){
 get('Name').disabled=!enabled
 get('Params').inert=!enabled
}
function load(keep=false,selectionOnly=false){
 cancelCheck()
 structuredControls(true)
 dirty=false;version++
 get('Kind').value=current.key
 if(panel==='Shape')root.querySelector('.gg-scroll').scrollTop=0
 draft=structuredClone(current.scene.objects[current.scene.active].recipe)
 syncJSON();editor();refresh(keep,selectionOnly)
}
function remember(list,item){
 list.push({recipe:item.recipe,key:item.key,mesh:item.mesh})
 if(list.length>20)list.shift()
 // Keep recent built meshes for instant undo. Older entries rebuild on demand.
 let total=0
 for(let i=list.length-1;i>=0;i--){
  const mesh=list[i].mesh
  if(!mesh)continue
  total+=mesh.vertices.length+(mesh.triangles?.length||0)
  if(total>600000&&i<list.length-1)delete list[i].mesh
 }
}
function install(item,keep=false){
 if(current)remember(history,current)
 current=item;future.length=0;load(keep)
}
function compass(){
 const nav=document.createElement('div')
 nav.className='gs-compass'
 nav.setAttribute('aria-label','Axis views')
 const buttons=['Right','Front','Top'].map((name,i)=>{
  const button=document.createElement('button')
  button.textContent='XYZ'[i]
  button.title=name+' view'
  button.onclick=()=>view.view(name)
  nav.append(button)
  return button
 })
 stage.append(nav)
 get('Canvas').addEventListener('geometry-camera',()=>{
  const [r,u,f]=view.axes()
  for(const [id,axis] of Object.entries({Front:[0,-1,0],Top:[0,0,1],Right:[1,0,0],Iso:[1,-1,1].map(x=>x/Math.sqrt(3))})){
   const pressed=String(axis.every((v,i)=>Math.abs(v-f[i])<.0001))
   if(get(id).getAttribute('aria-pressed')!==pressed)get(id).setAttribute('aria-pressed',pressed)
  }
  buttons.forEach((button,i)=>{
   const dir=i===1?-1:1
   button.style.transform='translate('+dir*30*r[i]+'px,'+(-dir*30*u[i])+'px)'
   button.style.zIndex=Math.round(10+dir*8*f[i])
   button.classList.toggle('aligned',dir*f[i]>.999)
  })
 })
}
function init(){
 if(!view){
  view=createGeometryView(get('Canvas'))
  get('Mode').onchange()
  createStudioGizmo(api,stage)
  createStudioSculpt(api,stage)
  createStudioEdit(api,stage)
  createStudioReference(api,stage,get('Reference'))
  compass()
  openExample('radial')
 }
 view.resize()
}
function undo(from,to){
 if(!from.length)return
 guard()
 const item=from.at(-1)
 let next
 if(item.mesh){
  const scene=GFEMScene.normalize(item.recipe)
  scene.active??=0
  next={recipe:item.recipe,scene,key:item.key,mesh:item.mesh}
 }else next=state(item.recipe,item.key)
 remember(to,current);from.pop();current=next;load()
}
function guard(){
 if(pending)throw Error('Accept or discard the OMP preview first.')
 if(dirty)throw Error('Update or reset the current draft first.')
}
get('Undo').onclick=()=>attempt(()=>undo(history,future))
get('Redo').onclick=()=>attempt(()=>undo(future,history))
get('Name').oninput=()=>{draft.name=get('Name').value;changed();syncJSON()}
let checkTimer
function cancelCheck(){clearTimeout(checkTimer);checkTimer=null}
function checkRecipe(){
 cancelCheck()
 attempt(()=>{
  const r=JSON.parse(get('Recipe').value)
  if(!GFEMGeometry.kinds.includes(r?.kind))throw Error('Choose a valid geometry kind.')
  GFEMGeometry.build(r)
  draft=r;editor();structuredControls(true)
 })
}
get('Recipe').oninput=()=>{
 changed()
 structuredControls(false)
 cancelCheck()
 checkTimer=setTimeout(checkRecipe,300)
}
get('Recipe').onblur=e=>{if(checkTimer&&e.relatedTarget!==get('Build')&&e.relatedTarget!==get('Reset'))checkRecipe()}
get('Build').onclick=()=>attempt(()=>{
 cancelCheck()
 const r=JSON.parse(get('Recipe').value)
 install(replaceActive(r,r.kind))
})
get('Reset').onclick=()=>attempt(load)
get('Kind').onchange=()=>attempt(()=>{
 const key=get('Kind').value
 if(dirty){get('Kind').value=current.key;guard()}
 const recipe=structuredClone(examples[key])
 try{
  const next=starter.has(current.scene)?state(recipe,key):replaceActive(recipe,key)
  panel='Shape'
  install(next)
 }catch(e){get('Kind').value=current.key;throw e}
 view.view('Iso')
})
get('New').onclick=()=>attempt(()=>{
 guard()
 panel='Shape'
 get('Tool').value='select'
 install(state(structuredClone(examples.cylinder)))
 view.view('Iso')
})
get('Open').onclick=()=>attempt(()=>{guard();get('File').click()})
let openRequest=0
get('File').onchange=async e=>{
 const file=e.target.files[0],start=version
 e.target.value=''
 if(!file)return
 const request=++openRequest
 try{
  const warnings=[]
  const r=await GFEMGeoIO.read(file,warnings)
  if(request!==openRequest)return
  guard()
  if(start!==version)throw Error('Geometry changed while opening the file. Open it again.')
  install(state(r))
  if(warnings.length)status(warnings.join(' ')+' · '+get('Status').textContent)
 }catch(e){if(request===openRequest)status(e.message,true)}
}
for(const [id,format] of [['Save','json'],['OBJ','obj'],['STL','stl']])
 get(id).onclick=()=>attempt(()=>{guard();GFEMGeoIO.download(current.recipe,current.mesh,format)})
function openExample(key){
 guard()
 const radial=key==='radial'||key==='exploded'
 const recipe=radial?studioRadial():key==='studio'?studioDemo():{...structuredClone(examples.bird),name:'Bird'}
 const next=state(key==='exploded'?studioRadial.toggle(recipe):recipe)
 if(radial)starter.add(next.scene)
 panel=radial||key==='studio'?'Objects':'Shape'
 get('Tool').value='select'
 get('Mode').value='rendered'
 get('Mode').onchange()
 install(next)
 view.view(radial?'Radial':'Front')
}
root.addEventListener('gfem:open-example',e=>attempt(()=>openExample(e.detail)))
get('GLB').onclick=()=>attempt(()=>{guard();downloadStudioGLB(current.scene,current.mesh)})
get('Combine').onclick=()=>attempt(()=>openStudioSolid(api))
get('Solo').onclick=()=>{solo=!solo;isolation(true);window.dispatchEvent(new Event('gfem:geometry'))}
root.addEventListener('keydown',e=>{
 if(!view||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,select,textarea,[contenteditable]'))return
 const key=e.key.toLowerCase(),tool={g:'move',r:'rotate',s:'scale',v:'select',e:'edit',b:'sculpt'}[key]
 if(key==='/'||key==='f'){
  e.preventDefault()
  get(key==='/'?'Solo':'Fit').click()
 }else if(tool&&!pending){
  e.preventDefault()
  get('Tool').value=tool
  get('Tool').onchange()
 }
})
get('FEA').onclick=()=>attempt(()=>{guard();openStudioFEA(api)})
get('Canvas').addEventListener('studio-backend',({detail:{path,graphics,area,minQuality}})=>{
 get('Backend').textContent=path==='Path'?graphics:'Blood · '+(path==='Pending'?'Preparing normals…':path+' normals')+' · '+graphics
 get('Backend').title=path==='Path'?'Curve view':'Blood via WebAssembly · Surface area '+format(area)+' mm² · Minimum triangle quality '+minQuality.toFixed(4)
 get('Quality').textContent=path==='Path'?'No triangles':'Thin   0                 1   Equilateral   ·   Min '+minQuality.toFixed(3)
})
get('Mode').onchange=()=>{
 get('Quality').hidden=get('Mode').value!=='quality'
 stage.dataset.mode=get('Mode').value
 view.mode(get('Mode').value)
}
get('Tool').onchange=()=>{
 window.dispatchEvent(new Event('gfem:geometry'))
 get('Canvas').focus({preventScroll:true})
}
get('Wire').onchange=e=>view.wire(e.target.checked)
get('Fit').onclick=()=>view.fit()
for(const name of ['Iso','Top','Front','Right'])get(name).onclick=()=>view.view(name)
get('Chat').onclick=()=>{
 const button=document.getElementById('gfemAssistant')
 if(button.getAttribute('aria-expanded')!=='true')button.click()
 document.querySelector('#gfemChat textarea').focus()
}
if(globalThis.GFEMSources)GFEMSources.geometry=()=>{
 if(!current)return null
 guard()
 const {mesh,recipe}=current
 if(mesh.lines)throw Error('Sweep the curve to create a surface for Media.')
 const triangles=GFEMSkin(mesh.vertices,mesh.triangles),normals=GFEMStage.givenNormals(mesh)
 return {title:title(recipe),field:'Geometry',unit:'',lo:0,hi:0,factor:0,frames:1,frame:0,
  closed:!!mesh.report?.ok,note:'Geometry snapshot · Media uses its own finish and lighting.',
  get:()=>({triangles,normals})}
}
globalThis.GFEMPrintSources.geometry=()=>{
 if(!current||current.mesh.lines)throw Error('Create a surface in Geometry Generation first.')
 guard()
 return {name:title(current.recipe),vertices:current.mesh.vertices,faces:current.mesh.triangles}
}
get('Print').onclick=()=>attempt(()=>{
 guard()
 document.querySelector('[data-page=printing]').click()
 document.getElementById('prSource').value='geometry'
 document.getElementById('prUse').click()
})
function finish(apply){
 if(!pending)return
 const next=pending
 pending=null
 if(apply)install(next)
 else load()
 window.dispatchEvent(new CustomEvent('gfem:geometry-review',{detail:apply?'accepted':'discarded'}))
}
get('Apply').onclick=()=>attempt(()=>finish(true))
get('Discard').onclick=()=>attempt(()=>finish(false))
document.querySelector('[data-page=geometry]').addEventListener('click',()=>attempt(init))
function revise(updates){
 const scene=structuredClone((pending||current).scene)
 for(const u of updates){
  const obj=scene.objects[u.index]
  if(!Number.isInteger(u.index)||!obj)throw Error('Inspect again and use a valid object index.')
  for(const key of ['parent','hidden','position','rotation','scale','modifiers'])
   if(Object.hasOwn(u,key))obj[key]=structuredClone(u[key])
  if(u.material)obj.material={...obj.material,...u.material}
 }
 scene.active=updates[0].index
 return scene
}
globalThis.GFEMGeometryStudio={
 get version(){return version},
 inspect(){
  if(!current)return null
  const {recipe:r,mesh,scene}=pending||current
  const summary=JSON.stringify(r).length>=16000
  const recipe=summary?{kind:'scene',active:scene.active,objects:scene.objects.map((o,index)=>({
   index,name:o.recipe.name,kind:o.recipe.kind,parent:o.parent,hidden:o.hidden,
   position:o.position,scale:o.scale,rotation:o.rotation,material:o.material,modifierCount:o.modifiers?.length
  }))}:r
  return {version,dirty,pending:!!pending,summary,recipe,dimensionsMm:mesh.dimensions}
 },
 captureViews(){
  if(root.hidden||!view)throw Error('Open Geometry Generation first.')
  if(dirty)throw Error('Update or reset the draft first.')
  return ['Front','Right','Top','Iso'].map(name=>view.capture(name))
 },
 stage(recipe,revision,active=()=>true){
  if(root.hidden||!current||revision!==version)throw Error('Open Geometry Generation and start a fresh request.')
  if(dirty)guard()
  if(recipe.kind==='combine'){
   return proposeStudioSolid(pending||current,recipe).then(({scene,deviation})=>{
    if(!active())throw Error('The request is no longer active.')
    const staged=GFEMGeometryStudio.stage(scene,revision)
    return {...staged,maxShiftMm:deviation,replacesScene:true,filled:!!recipe.fill}
   }).catch(e=>({ok:false,code:'SOLID_PREVIEW',message:e.message}))
  }
  if(recipe.kind==='patch')recipe=revise(recipe.updates)
  pending=state(structuredClone(recipe))
  version++
  get('Kind').value=pending.key
  if(panel==='Shape')root.querySelector('.gg-scroll').scrollTop=0
  draft=structuredClone(pending.scene.objects[pending.scene.active].recipe)
  syncJSON();editor();refresh()
  return {ok:true,status:'pending',name:title(recipe),dimensionsMm:pending.mesh.dimensions,triangles:pending.mesh.triangles.length,issues:[...(pending.mesh.report?.errors||[]),...(pending.mesh.report?.warnings||[])]}
 },
 discard(){finish(false)}
}
globalThis.GFEMDrafts?.geometry({report:status,
 read:()=>current&&{recipe:current.recipe,key:current.key,pending:!!pending,edited:history.length>0,text:dirty?get('Recipe').value:null,name:current.scene.name||title(current.scene.objects[current.scene.active].recipe)},
 load(recipe,key,text){guard();const next=state(recipe,key);if(text!=null||recipe.kind!=='scene')panel='Shape';install(next);if(text!=null){get('Recipe').value=text;changed();structuredControls(false);checkRecipe()}}
})
})()
