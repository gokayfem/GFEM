;(()=>{
 'use strict'
 const rm=id=>document.getElementById('rm'+id)
 const page=document.querySelector('[data-page=remesh]')
 const preset=rm('example'), view=rm('view')
 let scene,examples,input,result,job,incoming,revision=0
 const message=text=>rm('status').textContent=text
 const fmt=x=>Number(x.toPrecision(5)).toLocaleString('en-US',{maximumSignificantDigits:5})

 function draw(){
  const mode=view.value, mesh=mode==='input'?input:result
  const opts={wire:rm('wire').checked}
  if(mode==='field'){
   opts.field=mesh.field
   opts.normals=mesh.normals
   opts.length=mesh.stats.meanLength
   opts.symmetry=rm('mode').value==='tri'?6:4
  }
  if(mode==='quality')opts.quality=mesh.quality
  rm('legend').textContent=mode==='quality'?'0 poor · 1 ideal':''
  scene.mesh(mesh,opts)
 }

 globalThis.GFEMPrintSources.remesh=()=>{
  const mesh=view.value==='input'?input:result
  if(!mesh)throw Error('Choose a surface in Surface Meshing first.')
  return mesh
 }
 if(globalThis.GFEMSources)GFEMSources.remesh=()=>{
  const mesh=view.value==='input'?input:result
  if(!mesh)return null
  const {vertices,faces,quality}=mesh
  const triangles=GFEMSkin(vertices,faces,(_,i)=>quality?Math.max(0,quality[i]):-1)
  return {title:'Surface Meshing',field:quality?'Face quality':'Input surface',unit:'',
   lo:0,hi:quality?1:0,factor:0,frames:1,frame:0,closed:false,
   note:quality?'Remeshed surface · 0 poor to 1 ideal':'Source geometry',get:()=>({triangles})}
 }
 function publish(mesh){
  result=mesh
  rm('save').disabled=rm('shell').disabled=!result
  for(const option of view.options)option.disabled=option.value!=='input'&&!result
  view.value=result?'result':'input'
  const stats=result?.stats
  const quads=result?.faces.filter(f=>f.length===4).length
  const values=result?[result.vertices.length,result.faces.length-quads,quads,fmt(stats.meanLength),
   fmt(stats.area),((stats.area/stats.inputArea-1)*100).toFixed(2).replace(/^-0\.00$/,'0.00')+'%',stats.components,stats.euler,stats.sampleMax<1e-10?'0':fmt(stats.sampleMax),fmt(result.quality.reduce((a,b)=>Math.min(a,b),1))]:[]
  ;['nodes','tris','quads','mean','area','delta','components','euler','deviation','worst'].forEach((id,i)=>{
   rm(id).textContent=values[i]??'—'
  })
  draw()
 }

 function stop(){
  job?.terminate()
  job=null
  rm('cancel').hidden=true
  rm('run').disabled=false
 }

 function run(){
  const length=rm('length').valueAsNumber
  rm('length').setCustomValidity(length>0?'':'Enter a positive target edge length.')
  for(const id of ['length','limit','crease','iterations'])if(!rm(id).reportValidity())return
  stop()
  if(result)publish(null)
  const options={length,preserveShape:rm('preserve').checked,mode:rm('mode').value,crease:+rm('crease').value,iterations:+rm('iterations').value}
  if(rm('limit').value!=='')options.maxDeviation=rm('limit').valueAsNumber
  const source=document.getElementById('elengine').textContent+`
   ;self.onmessage=async({data})=>{
    try{postMessage({mesh:await globalThis.surfaceRemesh(data.input,data.options)})}
    catch(err){postMessage({error:err.message})}
   }`
  const start=performance.now()
  try{
   const url=URL.createObjectURL(new Blob([source],{type:'application/javascript'}))
   try{job=new Worker(url)}finally{URL.revokeObjectURL(url)}
   const worker=job
   worker.onerror=e=>{
    if(job!==worker)return
    stop()
    message('Worker failed. '+e.message)
   }
   worker.onmessage=({data})=>{
    if(job!==worker)return
    stop()
    if(data.error)return message(data.error+(input.warnings?.length?' · '+input.warnings.join(' '):''))
    publish(data.mesh)
    const {passes,usedTarget,sampleMax,conforming,deviationLimit}=data.mesh.stats
    const attempts=passes?' · '+passes+' passes · final target '+fmt(usedTarget)+' mm':''
    const shape=deviationLimit?' · '+(conforming?'Source contours retained':'Target mesh accepted')+' · Sampled limit '+fmt(deviationLimit)+' mm':''
    const caution=sampleMax>.2*length||data.mesh.quality.some(q=>q<.2)?' · Inspect geometry and face quality before analysis':''
    message('Remeshed in '+Math.round(performance.now()-start)+' ms'+attempts+shape+caution+(input.warnings?.length?' · '+input.warnings.join(' '):''))
   }
   rm('run').disabled=true
   rm('cancel').hidden=false
   message('Remeshing…')
   worker.postMessage({input,options})
  }catch(e){stop();message(e.message)}
 }

 // A scale-aware starting size for imported surfaces without a preset target.
 function target(vertices){
  const lo=vertices[0].slice(),hi=lo.slice()
  for(const p of vertices)for(let i=0;i<3;i++){
   lo[i]=Math.min(lo[i],p[i])
   hi[i]=Math.max(hi[i],p[i])
  }
  return Number((Math.hypot(...hi.map((x,i)=>x-lo[i]))/20).toPrecision(3))
 }
 function load(mesh,key){
  revision++
  stop()
  input=mesh
  preset.querySelector('[value=external]')?.remove()
  if(!key)preset.add(new Option(mesh.name||'Imported surface','external'))
  preset.value=key||'external'
  rm('Source').textContent=rm('Source').title=preset.selectedOptions[0].text
  rm('length').value=mesh.length||target(mesh.vertices)
  rm('vertices').textContent=mesh.vertices.length
  rm('faces').textContent=mesh.faces.length
  publish(null)
  scene.reset()
  run()
 }

 function populate(){
  if(examples)return
  examples=surfaceExamples()
  for(const [key,mesh] of Object.entries(examples))preset.add(new Option(mesh.name,key))
 }
 preset.addEventListener('gfem:populate',populate)
 function init(){
  if(scene)return
  scene=spatial(rm('gpu'),rm('overlay'))
  populate()
 }
 page.addEventListener('click',()=>{
  init()
  if(incoming)load(incoming)
  else if(!input)load(examples[preset.value],preset.value)
  else draw()
 })
 globalThis.openSurface=mesh=>{
  incoming=mesh
  try{page.click()}finally{incoming=null}
 }
 preset.onchange=()=>load(examples[preset.value],preset.value)
 rm('open').onclick=()=>rm('file').click()
 rm('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  const id=++revision
  try{
   if(file.size>16*1024*1024)throw Error('Source OBJ is larger than 16 MiB.')
   const text=await file.text()
   if(id===revision)load({...surfaceIO.readOBJ(text),name:file.name})
  }catch(err){if(id===revision)message(err.message)}
 }
 rm('save').onclick=()=>{
  try{downloadText('remeshed.obj',surfaceIO.writeOBJ(result))}
  catch(err){message(err.message)}
 }
 rm('shell').onclick=()=>{
  try{globalThis.openShellModel(surfaceIO.asShell(input.warnings?.length?{...result,warnings:input.warnings}:result))}
  catch(err){message(err.message)}
 }
 for(const id of ['mode','preserve','length','limit','crease','iterations'])rm(id).oninput=()=>{
  rm('limit').placeholder=rm('preserve').checked?'Auto (5%)':'Off'
  stop()
  if(result)publish(null)
  message('Settings changed. Select Remesh to update.')
 }
 rm('run').onclick=run
 rm('cancel').onclick=()=>{stop();message('Remeshing cancelled.')}
 rm('fit').onclick=()=>scene.fit()
 rm('reset').onclick=()=>scene.reset()
 rm('wire').onchange=view.onchange=draw
})()

