// A print is an explicit, undeformed snapshot. It never writes back to a study.
;(()=>{
'use strict'
const el=id=>document.getElementById('pr'+id)
const root=document.getElementById('printing'),page=document.querySelector('[data-page=printing]')
const text=(id,s)=>{el(id).textContent=s;el(id).title=s}
const fmt=n=>Number.isFinite(n)?Number(n.toFixed(3)).toString():'—'
const num=id=>el(id).valueAsNumber
const axis=['X','Y','Z']
const tabs=[...root.querySelectorAll('[data-pr]')]
function tab(name){
 for(const b of tabs){
  el(b.dataset.pr).hidden=b.dataset.pr!==name
  b.setAttribute('aria-pressed',b.dataset.pr===name)
 }
 root.querySelector('.propertySheet').scrollTop=0
}
for(const b of tabs)b.onclick=()=>tab(b.dataset.pr)
function status(message,error=false){
 text('Status',message)
 root.querySelector('footer').classList.toggle('error',error)
}
function note(parent,message,bad=false){
 if(!message)return
 const box=document.createElement('small')
 box.textContent=message
 if(bad)box.className='bad'
 parent.append(box)
}
function rows(id,values){
 const parent=el(id)
 parent.replaceChildren()
 for(const [label,value] of values){
  const row=document.createElement('label')
  for(const item of [label,value]){
   const span=document.createElement('span')
   span.textContent=item
   row.append(span)
  }
  parent.append(row)
 }
}
function block(){
 return {name:'Test block',vertices:[[0,0,0],[30,0,0],[30,20,0],[0,20,0],[0,0,10],[30,0,10],[30,20,10],[0,20,10]],
  faces:[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]}
}
function triangles(input){
 const {name,vertices:points,faces:polygons,tensors}=input
 const vertices=[],faces=[],map=new Map(),stress=input.stress?[]:null
 function vertex(i){
  if(!map.has(i)){
   if(!points[i]||!Number.isInteger(i))throw Error('Invalid surface index.')
   map.set(i,vertices.length)
   vertices.push(Array.from(points[i]))
  }
  return map.get(i)
 }
 polygons.forEach((poly,index)=>{
  if(poly.length!==3&&poly.length!==4)throw Error('Triangulate faces with more than four corners first.')
  const nodes=poly.map(vertex)
  for(let i=2;i<nodes.length;i++){
   faces.push([nodes[0],nodes[i-1],nodes[i]])
   if(stress)stress.push(input.stress[index])
  }
 })
 return {name:name||'Print part',vertices,faces,stress,tensors,reconstructed:input.reconstructed===true,flatCaps:input.flatCaps===true}
}
function options(){
 const bad=el('Setup').querySelector('input:invalid')
 if(bad)throw Error('Check '+bad.previousElementSibling.textContent+' in Setup.')
 return {up:el('Up').value,bed:axis.map(num),layer:num('Layer'),angle:num('Angle'),wall:num('Wall'),
  nozzle:num('Nozzle'),fill:num('Fill'),walls:num('Walls'),density:PrintProfiles.materials[el('Material').selectedIndex].density}
}
let worker,job,revision=0,busy=false,source,undo,report,viewer,paths,play,frame,section,settings,dirty=true
const workerCode=document.getElementById('printCore').textContent+
 '\n;self.onmessage=e=>{try{postMessage({value:PrintJob.run(e.data)})}catch(err){postMessage({error:err.message})}}'
function interrupt(){
 if(job){
  clearTimeout(job.timer)
  job.reject(new DOMException('Cancelled','AbortError'))
  job=null
 }
 worker?.terminate()
 worker=null
 dirty=true
}
function request(data,onProgress){
 // Only optimization needs both the structural solver and Manifold. Use
 // a one-shot worker so ordinary inspection keeps its small worker and cache.
 const web=data.task==='web'
 if(web)interrupt()
 if(!worker){
  const parts=web?[document.getElementById('elengine').textContent,'\n;',document.getElementById('printCore').textContent,'\n;',solidSource]:[workerCode]
  const url=URL.createObjectURL(new Blob(parts,{type:'text/javascript'}))
  try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
 }
 return new Promise((resolve,reject)=>{
  const finish=(error,value)=>{
   if(job?.resolve!==resolve)return
   clearTimeout(job.timer)
   job=null
   if(error){interrupt();reject(Error(error))}
   else resolve(value)
  }
  job={resolve,reject,timer:setTimeout(()=>finish('Print operation timed out. Try a smaller mesh.'),web?120000:30000)}
  worker.onmessage=e=>{
   if(job?.resolve!==resolve)return
   if(e.data.progress){onProgress?.(e.data.progress);return}
   finish(e.data.error,e.data.value)
   if(web)interrupt()
  }
  worker.onerror=e=>finish(e.message||'Print worker failed.')
  try{worker.postMessage(web?{...data,binary:solidBinary}:data)}catch(e){finish(e.message)}
 })
}
function buttons(){
 const valid=!!report&&!busy,toolpath=el('View').value==='paths'
 el('3MF').disabled=el('STL').disabled=!valid||!report.ready||toolpath
 el('Auto').disabled=!valid||toolpath
 el('Repair').disabled=busy||!source||!!undo||toolpath
 el('Undo').disabled=busy||!undo||toolpath
 el('Design').inert=!valid
 el('Stop').hidden=!busy
 el('View').disabled=!valid
 for(const id of ['Fit','Reset','Wire','Bed'])el(id).disabled=!valid||!el('Section').hidden
}
function pause(){clearInterval(play);play=null;text('Play','Play')}
function clear(keepView=false){
 pause()
 report=section=null
 for(const id of ['Stats','Rank','Issues','Estimate','Size','Brief','Legend'])el(id).replaceChildren()
 el('Cursor').hidden=true
 if(!keepView){
  el('Section').hidden=true
  root.querySelector('.sp-view').classList.add('prEmpty')
 }
 el('Study').inert=el('Design').inert=true
}
async function action(message,fn,invalidate=false){
 const ticket=++revision
 if(job)interrupt()
 pause()
 if(invalidate)clear()
 busy=true
 buttons()
 status(message)
 try{await fn(()=>ticket===revision)}
 catch(e){if(ticket===revision)status(e.message,true)}
 finally{if(ticket===revision){busy=false;buttons()}}
}
function inspect(auto=false,fit=false,changes=[]){
 return action('Checking geometry and build volume…',async current=>{
  const opts=options()
  if(!source)throw Error('Load a part first.')
  const result=await request({task:'inspect',source:dirty?source:null,options:{...opts,auto}})
  if(!current())return
  dirty=false
  report=result
  settings={...opts,up:report.up}
  el('Up').value=report.up
  el('Study').inert=el('Design').inert=false
  details(changes)
  if(auto||!report.ready)tab('Check')
  if(fit)el('Index').value=1
  render(fit)
 },true)
}
function load(input,changes=[],original=null){
 el('Paths').hidden=true
 el('Geometry').hidden=false
 const next=triangles(input)
 source=next
 dirty=true
 undo=original
 paths=null
 el('View').querySelector('[value=paths]').disabled=true
 el('View').querySelector('[value=stress]').disabled=!source.stress
 el('Pattern').querySelector('[value=stress]').disabled=!source.stress
 if(!source.stress)el('Pattern').value='uniform'
 el('PatternNote').hidden=el('Pattern').value!=='stress'
 el('View').value=(source.reconstructed||source.flatCaps)?'solid':'overhang'
 text('Name',source.name)
 return inspect(false,true,changes)
}
function use(id=el('Source').value){
 try{
  const input=id==='block'?block():id==='rotor'?elementSkin(gfemRotor):id==='elements'?elementSkin(projectEditor.take()):GFEMPrintSources[id]()
  load(input)
 }catch(e){status(e.message,true)}
}
function details(changes){
 const {mesh,audit:a,crossings:c,pose:p,wall:w,rank,ready}=report
 const size=p.size.map(fmt).join(' × ')+' mm'
 text('Size',size)
 text('Brief',p.layers+' layers · '+fmt(p.overhangArea)+' mm² overhang · '+(ready?'Geometry checked':'Review checks'))
 rows('Stats',[['Envelope',size],['Fits build volume',p.fits?'Yes':'No'],['Triangles',mesh.faces.length],['Shells',a.components],
  ['Open edges',a.openEdges],['Non-manifold edges',a.nonManifold],['Intersections',c.complete?c.pairs:'Incomplete'],
  ['Volume',a.ok?fmt(a.volume/1000)+' cm³':'—'],['Bed contact',fmt(p.contactArea)+' mm²'],['Overhangs',fmt(p.overhangArea)+' mm²'],
  ['Min. sampled wall',w.minimum===null?'—':fmt(w.minimum)+' mm'],['Thin samples',w.thin.length+' / '+w.sampled]])
 const errors=[...a.errors,c.warning,c.pairs&&c.pairs+' intersecting face pairs.',!p.fits&&'Outside the build volume.'].filter(Boolean)
 const issues=el('Issues')
 issues.replaceChildren()
 for(const msg of errors)note(issues,msg,true)
 for(const msg of [...changes,...a.warnings,!p.contactArea&&'No flat bed contact.',w.warning])note(issues,msg)
 el('Rank').replaceChildren()
 for(const row of rank){
  const b=document.createElement('button')
  b.textContent=row.up+' · '+(row.fits?fmt(row.supportVolume/1000)+' cm³':'Too large')
  b.title='Estimated support · '+row.layers+' layers'
  b.setAttribute('aria-pressed',row.up===report.up)
  b.onclick=()=>{el('Up').value=row.up;inspect(false,true)}
  el('Rank').append(b)
 }
 if(ready){
  const mass=PrintProfiles.estimate({...settings,volume:a.volume,area:a.area})
  rows('Estimate',[['Est. mass',fmt(mass.grams)+' g'],['Est. filament',fmt(mass.metres)+' m'],['Solid mass',fmt(mass.solidGrams)+' g']])
  note(el('Estimate'),mass.warning)
 }
 status(errors[0]||changes[0]||'Checked · Review walls, supports and slicer settings before printing.',!ready)
 printStudy({source,pose:p,up:report.up,options:settings})
 printMaterial({source,up:report.up})
 printDesign({source,generate})
}
function generate(task,params,onProgress){
 return action('Generating '+task+' geometry…',async current=>{
  const {surface,history,fraction,ribs,check}=await request({task,params},onProgress)
  if(!current())return
  if(task==='web'){
   tab('Check')
   return load(surface,[
    'Optimized web · '+ribs+' fitted ribs · '+fmt(100*fraction)+'% free area (target '+fmt(100*params.fraction)+'%).',
    'Weighted compliance · '+fmt(history[0])+' → '+fmt(history.at(-1))+' N·mm on the density grid.',
    check.warning||'Fitted profile · '+fmt(check.compliance)+' N·mm · peak motion '+fmt(Math.max(...check.results.map(r=>r.peakDisplacement)))+' mm on the same grid. Verify on a finer mesh.',
    Math.abs(fraction-params.fraction)>.02?'The fitted ribs differ from the target by more than two percentage points. Review width and clearance.':'',
    'Return to Design to review the iterations or edit the brief.'
   ])
  }
  const notes=history?['Normalized compliance · '+fmt(history[0])+' → '+fmt(history.at(-1))+' before thresholding. Check the extracted shape independently.']:['Lattice plate · Reanalyse before use.']
  tab('Check')
  if(history&&params.smooth)notes.push(surface.reconstructed?
   'Interpolated surface. Reanalyse this geometry before use.':
   'Using thresholded cells. Interpolation could not preserve a valid shell at this threshold.')
  return load(surface,notes)
 })
}

function drawSection(){
 if(section&&!el('Section').hidden)drawPrintSection(el('Section'),section.data,section.bounds)
}
async function slice(){
 if(!report||el('Section').hidden)return
 const toolpath=el('View').value==='paths'
 const i=+el('Index').value
 const [x,y]=settings.bed,[w,h]=report.pose.size
 const bounds=[(x-w)/2,(y-h)/2,(x+w)/2,(y+h)/2]
 const z=toolpath?paths.layers[i-1].z:((i-1)*settings.layer+Math.min(i*settings.layer,report.pose.height))/2
 text('Depth',i+' / '+el('Index').max+' · '+fmt(z)+' mm')
 if(toolpath){
  section={data:paths.layers[i-1],bounds:paths.bounds}
  drawSection()
  return
 }
 if(job||dirty)return
 try{
  const data=await request({task:'slice',z,adaptive:el('Pattern').value==='stress',nozzle:settings.nozzle,spacing:settings.fill?100*settings.nozzle/settings.fill:0,angle:i%2?45:-45})
  if(el('View').value!=='layers')return
  if(i!==+el('Index').value)return slice()
  section={data,bounds}
  drawSection()
 }catch(e){
  if(e.name==='AbortError')return
  pause()
  section=null
  el('Section').width=1
  status(e.message,true)
 }
}
function render(fit=false){
 if(!report)return
 const {pose,mesh,wall,audit,crossings}=report
 const view=el('View').value,toolpath=view==='paths',flat=toolpath||view==='layers'
 root.querySelector('.sp-view').classList.remove('prEmpty')
 el('Geometry').hidden=toolpath
 el('Paths').hidden=!toolpath
 el('Section').hidden=el('Cursor').hidden=!flat
 buttons()
 el('Legend').className=''
 if(flat){
  text('Legend','')
  el('Index').max=toolpath?paths.layers.length:Math.max(1,pose.layers)
  if(toolpath){
   text('Brief',paths.name+' · '+fmt(paths.metres)+' m · ~'+fmt(paths.seconds/60)+' min')
   text('Size','Read-only · '+paths.warnings.length+' warnings')
   status(paths.warnings[0]||'Linear and XY arc moves · Time excludes waits and acceleration. No printer commands are sent.')
  }
  if(dirty&&!toolpath)return inspect()
  slice()
  return
 }
 viewer??=printPreview(el('GPU'),el('Overlay'))
 const hot={overhang:pose.overhangs,wall:wall.thin,defects:audit.badFaces.concat(crossings.badFaces)}[view]
 viewer.draw(mesh,{view,hot,smooth:source.reconstructed,stress:source.stress,wire:el('Wire').checked,bed:el('Bed').checked?settings.bed:null})
 if(fit)viewer.fit()
 if(hot){
  const key={overhang:'Overhangs < '+settings.angle+'°',wall:'Samples < '+settings.wall+' mm',defects:'Flagged faces'}[view]
  text('Legend',key+' · '+new Set(hot).size)
  el('Legend').className='flag'
 }else if(view==='stress'){
  text('Legend','Peak von Mises · 0 – '+fmt(source.stress.reduce((x,y)=>Math.max(x,y),0))+' MPa')
  el('Legend').className='stress'
 }else text('Legend','')
}
function open(file){
 action('Reading '+file.name+'…',async current=>{
  if(file.size>32*1024*1024)throw Error('File exceeds 32 MiB.')
  const ext=file.name.split('.').pop().toLowerCase()
  const bytes=new Uint8Array(await file.arrayBuffer())
  if(!current())return
  if(ext==='gcode'||ext==='gco'){
   if(!report)throw Error('Load a reference part before previewing G-code.')
   const data=await request({task:'paths',text:new TextDecoder().decode(bytes)})
   if(!current())return
   if(!data.layers.length)throw Error('No supported toolpaths found.')
   // Frame actual extrusion, so an initial move from machine zero cannot
   // make a small print disappear. Travel-only files use their full extent.
   const bounds=[Infinity,Infinity,-Infinity,-Infinity]
   const extrusion=data.layers.some(l=>l.segments.length)
   for(const layer of data.layers)for(const move of (extrusion?layer.segments:layer.travel))for(const point of move)for(let k=0;k<2;k++){
     bounds[k]=Math.min(bounds[k],point[k])
     bounds[k+2]=Math.max(bounds[k+2],point[k])
    }
   paths={...data,name:file.name,bounds}
   rows('Moves',[['File',file.name],['Layers',data.layers.length],
    ['Est. filament',fmt(data.metres)+' m'],['Est. motion',fmt(data.seconds/60)+' min'],
    ['XY path span',fmt(bounds[2]-bounds[0])+' × '+fmt(bounds[3]-bounds[1])+' mm']])
   el('Warnings').replaceChildren()
   for(const msg of data.warnings)note(el('Warnings'),msg,true)
   tab('Check')
   el('View').querySelector('[value=paths]').disabled=false
   el('View').value='paths'
   el('Index').value=1
   render()
   return
  }
  let input
  if(ext==='3mf')input=await Print3MF.read(bytes)
  else if(ext==='stl')input=PrintSTL.read(bytes)
  else if(ext==='obj')input=surfaceIO.readOBJ(new TextDecoder().decode(bytes))
  else throw Error('Select STL, OBJ, 3MF or G-code.')
  if(current())load({...input,name:file.name},ext==='obj'?input.warnings:[])
 })
}
function download(format){
 if(!report?.ready||busy||el('View').value==='paths')return
 action('Checking export…',async current=>{
  if(dirty){
   const result=await request({task:'inspect',options:settings,source})
   if(!result.ready)throw Error('Review checks before export.')
   dirty=false
  }
  const bytes=await request({task:'export',format})
  if(!current())return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}))
  a.download=source.name.replace(/\.(stl|3mf|obj)$/i,'').replace(/[^\w.-]+/g,'-').slice(0,80)+'.'+format
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
  status('Exported '+a.download+' · Geometry only, in mm. Inspect in your slicer.')
 })
}
el('STL').onclick=()=>download('stl')
el('3MF').onclick=()=>download('3mf')
el('Play').onclick=()=>{
 if(play)return pause()
 if(el('Index').value===el('Index').max)el('Index').value=1
 text('Play','Pause')
 slice()
 play=setInterval(()=>{
  if(root.hidden||document.hidden||el('Index').value===el('Index').max)return pause()
  if(job)return
  el('Index').stepUp()
  slice()
 },125)
}
el('Index').oninput=()=>{pause();cancelAnimationFrame(frame);frame=requestAnimationFrame(slice)}
new ResizeObserver(drawSection).observe(el('Section'))
el('Stop').onclick=()=>{
 revision++
 interrupt()
 busy=false
 pause()
 buttons()
 status('Cancelled. Load a part to restart.')
}
el('Open').onclick=()=>el('File').click()
el('File').onchange=e=>{
 const f=e.target.files[0]
 e.target.value=''
 if(f)open(f)
}
el('Repair').onclick=()=>action('Repairing a copy…',async current=>{
 const result=await request({task:'repair',source})
 if(!current())return
 if(!result.changes.length)return status(result.warnings[0]||'No automatic repairs available.')
 tab('Check')
 load(result.mesh,result.changes.concat(result.warnings),source)
})
el('Undo').onclick=()=>load(undo,['Restored the original geometry.'])
el('Use').onclick=()=>use()
root.addEventListener('gfem:open-example',e=>{
 if(e.detail==='block'||e.detail==='rotor')use(e.detail)
})
el('Auto').onclick=()=>inspect(true,true)
el('Fit').onclick=()=>viewer?.fit()
el('Reset').onclick=()=>viewer?.reset()
for(const id of ['Wire','Bed','View'])el(id).onchange=()=>{
 pause()
 if(paths&&el('View').value!=='paths')details([])
 render()
}
for(const p of PrintProfiles.printers)el('Profile').add(new Option(p.name))
el('Profile').add(new Option('Custom'))
for(const m of PrintProfiles.materials)el('Material').add(new Option(m.name+' · '+m.density+' g/cm³'))
el('Setup').oninput=e=>{
 if(e.target.type!=='number')return
 if(['prX','prY','prZ','prNozzle','prLayer'].includes(e.target.id))el('Profile').selectedIndex=PrintProfiles.printers.length
 revision++
 if(job)interrupt()
 busy=false
 clear(true)
 buttons()
 status('Finish editing the setup to recheck the part.')
}
el('Setup').onchange=e=>{
 if(el('View').value==='paths')el('View').value='solid'
 if(e.target===el('Pattern')){
  el('PatternNote').hidden=el('Pattern').value!=='stress'
  el('View').value='layers'
 }
 if(e.target===el('Profile')){
  const p=PrintProfiles.printers[e.target.selectedIndex]
  if(p){
   axis.forEach((k,i)=>el(k).value=p.bed[i])
   el('Layer').value=p.layer
   el('Nozzle').value=p.nozzle
  }
 }
 inspect(false,e.target===el('Up'))
}
page.addEventListener('click',()=>{
 if(!source&&!busy)use()
 else if(report)requestAnimationFrame(()=>render())
})
if(location.hash==='#print')window.addEventListener('load',()=>page.click(),{once:true})
})()
