;(()=>{
'use strict'
function inputsFor({scene,mesh},ids){
 return ids.map(i=>{
  const {start,count,faceStart,faceCount}=mesh.ranges[i]
  return {name:scene.objects[i].recipe.name||scene.objects[i].recipe.kind,
   vertices:mesh.vertices.slice(start,start+count),
   triangles:mesh.triangles.slice(faceStart,faceStart+faceCount).map(f=>f.map(v=>v-start))}
 })
}
function launch(args){
 const url=URL.createObjectURL(new Blob([solidSource],{type:'text/javascript'}))
 let worker,timer
 function cancel(){
  clearTimeout(timer)
  worker?.terminate()
  URL.revokeObjectURL(url)
 }
 const promise=new Promise((resolve,reject)=>{
  worker=new Worker(url)
  timer=setTimeout(()=>reject(Error('Operation timed out. Reduce detail and try again.')),12000)
  worker.onerror=e=>reject(Error(e.message||'The solid worker could not start.'))
  worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data)
  worker.postMessage({...args,binary:solidBinary})
 }).finally(cancel)
 return {promise,cancel}
}
globalThis.proposeStudioSolid=async(item,{operation,base,tool,fill=false,stl=false})=>{
 const ids=item.mesh.ranges.flatMap((r,i)=>r?.faceCount?[i]:[])
 if(!ids.includes(base)||tool!=null&&(!ids.includes(tool)||tool===base))throw Error('Choose visible solid operands by index.')
 const selected=[base,...ids.filter(i=>i!==base&&(tool==null||tool===i))]
 if(selected.length<2&&operation!=='union')throw Error('Choose at least two solids.')
 const {recipe,deviation}=await launch({inputs:inputsFor(item,selected),operation,fill,stl}).promise
 const obj=item.scene.objects[base]
 recipe.name=operation+' · '+(obj.recipe.name||obj.recipe.kind).slice(0,90)
 return {scene:{kind:'scene',name:recipe.name,active:0,objects:[{recipe,material:obj.material}]},deviation}
}
globalThis.openStudioSolid=api=>{
 api.guard()
 const {mesh,scene,version}=api.read()
 const ids=mesh.ranges.flatMap((r,i)=>r?.faceCount?[i]:[])
 if(!ids.length)throw Error('Sweep the path into a surface first.')
 const box=document.createElement('dialog')
 box.className='gs-solid'
 box.setAttribute('aria-label','Combine solids')
 box.innerHTML=`
 <header><strong>Combine solids</strong><button aria-label="Close">×</button></header>
 <div class="gs-solid-main">
 <div class="gs-options">
 <label>Operation<select><option value="union">Union</option><option value="difference">Subtract</option><option value="intersection">Intersect</option></select></label>
 <label>Base object<select></select></label>
 <label>Tool objects<select><option value="all">All other visible objects</option></select></label>
 <label class="gs-fill"><input type="checkbox"> Fill enclosed cavities</label>
 <p>Each outward shell adds solid material. Fill removes sealed voids, including intentional ones.</p>
 <label class="gs-fill"><input type="checkbox"> Prepare for binary STL</label>
 <p>Rounds coordinates and may inset affected vertices by up to 0.00003 mm in total.</p>
 <p>Applying replaces the scene with the preview mesh and one finish. Undo restores the original. Save a copy to keep the scene open.</p>
 <details><summary>Manifold 4.0.0 · License</summary><pre></pre></details>
 </div>
 <section><canvas aria-label="Solid preview"></canvas><div role="status"></div></section>
 </div>
 <footer><button>Preview</button><button>Save solid JSON</button><button>Use solid</button></footer>`
 box.querySelector('pre').textContent=solidLicense
 const [operation,base,tool]=box.querySelectorAll('select'),[fill,stl]=box.querySelectorAll('input')
 const [close,run,save,use]=box.querySelectorAll('button'),note=box.querySelector('[role=status]')
 const name=i=>scene.objects[i].recipe.name||scene.objects[i].recipe.kind
 for(const i of ids)base.add(new Option((i+1)+' · '+name(i),i))
 if(ids.includes(scene.active))base.value=scene.active
 function updateTools(){
  tool.options.length=1
  for(const i of ids)if(i!==+base.value)tool.add(new Option((i+1)+' · '+name(i),i))
  tool.disabled=ids.length===1
 }
 updateTools()
 if(ids.length===1)operation.disabled=true
 document.body.append(box)
 box.showModal()
 const canvas=box.querySelector('canvas'),view=createGeometryView(canvas)
 view.mode('solid')
 let worker,result
 function status(text,bad=false){note.textContent=text;note.classList.toggle('bad',bad)}
 function cancel(){
  worker?.cancel();worker=null
  run.disabled=false
 }
 function invalidate(){
  cancel()
  result=null;save.disabled=use.disabled=true;canvas.style.visibility='hidden'
  status('Preview to check topology and intersections.')
 }
 function fresh(){
  api.guard()
  if(version!==api.read().version)throw Error('The scene changed. Reopen Combine solids.')
 }
 base.onchange=()=>{updateTools();invalidate()}
 tool.onchange=operation.onchange=fill.onchange=stl.onchange=invalidate
 close.onclick=()=>box.close()
 box.onclose=()=>{cancel();view.dispose();box.remove()}
 run.onclick=()=>{
  invalidate()
  try{
   fresh()
   const selected=[+base.value,...ids.filter(i=>i!==+base.value&&(tool.value==='all'||i===+tool.value))]
   const inputs=inputsFor({mesh,scene},selected)
   status('Combining '+inputs.length+' objects and checking the surface…')
   run.disabled=true
   const task=worker=launch({inputs,operation:operation.value,fill:fill.checked,stl:stl.checked})
   task.promise.then(data=>{
     if(task!==worker)return
     fresh()
     const recipe={...data.recipe,name:operation.selectedOptions[0].text+' · '+name(+base.value).slice(0,90)}
     const shape=GFEMGeometry.build(recipe),r=shape.report
     canvas.style.visibility='visible'
     view.set(shape)
     if(inputs.length>3)view.view('Front')
     result={recipe,shape}
     status('Closed · '+r.components+' shell'+(r.components===1?'':'s')+' · 0 intersections · '+shape.triangles.length.toLocaleString('en-US')+' triangles · '+Number(r.volume.toPrecision(6)).toLocaleString('en-US')+' mm³'+(data.deviation!=null?' · Max shift '+data.deviation.toFixed(7)+' mm':''))
     use.disabled=save.disabled=false
   }).catch(e=>{if(task===worker)status(e.message,true)})
     .finally(()=>{if(task===worker){worker=null;run.disabled=false}})
  }catch(e){cancel();status(e.message,true)}
 }
 save.onclick=()=>{try{fresh();GFEMGeoIO.download(result.recipe,result.shape,'json')}catch(e){status(e.message,true)}}
 use.onclick=()=>{
  try{
   fresh()
   api.commit({kind:'scene',active:0,name:result.recipe.name,objects:[{recipe:result.recipe,material:scene.objects[+base.value].material}]},false)
   box.close()
  }catch(e){status(e.message,true)}
 }
 run.click()
}
})()
