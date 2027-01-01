;(()=>{
'use strict'
const examples={
 enamel:{
  title:'Displacement',category:'Magnitude in mm',
  note:'The colors show how far each point moves. The scale stays fixed throughout the load cycle.',
  alt:'Rotor colored by displacement magnitude on a plain background.'
 },
 film:{
  title:'Matte blue',category:'Diffuse shading',
  note:'Soft shading shows the shape of the spokes and hub. A subtle blue tint follows the displacement.',
  alt:'Matte blue steel rotor on a light gray background.'
 }
}
const trigger=document.getElementById('examplesOpen')
const view=document.createElement('dialog')
view.id='shaderGallery'
view.setAttribute('aria-label','Examples')
view.innerHTML=`<div class="sgList">
 <h2>Model examples</h2>
 <div class="sgModels">
  <select id="sgWorkspace" aria-label="Example workspace"></select>
  <select id="sgModel" aria-label="Model example"></select>
  <button type="button" id="sgOpen">Open</button>
  <button type="button" id="sgDownload" hidden>Download .msh</button>
 </div>
 <h2>Shader examples</h2>
</div>
<div class="sgDetails">
 <h2>Study details</h2>
 <p id="sgNote" aria-live="polite"></p>
 <dl>
  <dt>Model</dt><dd>Six-spoke steel rotor</dd>
  <dt>Response</dt><dd>Linear static</dd>
  <dt>Load cycle</dt><dd>0–200%</dd>
  <dt>Deformation</dt><dd>×196.6</dd>
 </dl>
 <p>The animation scales a solved response. Open it in Media to orbit the rotor, scrub the load cycle and edit the shader.</p>
</div>
<div class="sgActions">
 <button id="sgLive" type="button">Open live in Media</button>
 <button id="sgEditor" type="button">Back to editor</button>
</div>
<div class="sgViewport">
 <div class="sgToolbar"><strong id="sgName"></strong><span>Recorded preview</span>
  <button id="sgPlay" type="button">Play loop</button>
 </div>
 <div class="sgImage"><img id="sgPreview" alt=""><span id="sgError" role="status"></span></div>
</div>`
const q=id=>view.querySelector('#sg'+id)
const img=q('Preview'),play=q('Play'),error=q('Error')
const motion=matchMedia('(prefers-reduced-motion: reduce)')
let selected='film',loop=!motion.matches&&!navigator.connection?.saveData,frame=''

function release(){
 img.removeAttribute('src')
 img.style.backgroundImage=''
 frame=''
}
function update(){
 if(!view.open||view.hidden||document.hidden)return release()
 const item=examples[selected],next=selected+(loop?'Loop':'Poster')
 if(next===frame)return
 frame=next
 for(const id of Object.keys(examples))q('-'+id).setAttribute('aria-pressed',id===selected)
 q('Name').textContent=item.title
 q('Note').textContent=item.note
 play.textContent=loop?'Stop loop':'Play loop'
 play.classList.toggle('playing',loop)
 error.textContent=''
 img.hidden=false
 img.alt=item.alt
 const asset=gfemGalleryAssets[selected]
 // Show the original lossless frame until the larger animation arrives.
 img.style.backgroundImage=loop?'url("'+asset.poster+'")':''
 img.src=loop?asset.loop:asset.poster
}
img.onload=()=>{img.style.backgroundImage=''}
img.onerror=()=>{
 if(!frame)return
 if(loop){loop=false;update()}
 else img.hidden=true
 error.textContent='Recorded preview unavailable. Open the example in Media.'
}

for(const id of ['film','enamel']){
 const item=examples[id]
 const button=document.createElement('button')
 button.type='button'
 button.id='sg-'+id
 button.innerHTML='<span class="sgSwatch" aria-hidden="true"></span><strong>'+item.title+'</strong><small>'+item.category+'</small>'
 button.onclick=()=>{selected=id;update()}
 view.querySelector('.sgList').append(button)
}
// Browsing must not change the active study. Copy options and commit only on Open.
const model=q('Model'),workspace=q('Workspace')
const sources={lab:'example',project:'pjexample',elements:'eltype',fluids:'flPreset',remesh:'rmexample'}
const standalone={
 geometry:[['radial','R7 radial engine'],['exploded','R7 exploded view'],['studio','Kingfisher'],['bird','Bird · implicit surface']],
 printing:[['rotor','Six-spoke rotor'],['block','Test block']],
 import:[['arch','Arch · Gmsh']]
}
for(const tab of document.querySelectorAll('#pages [data-page]')){
 const id=tab.dataset.page
 if(sources[id]||standalone[id])workspace.add(new Option(tab.textContent.trim(),id))
}
function chooseWorkspace(){
 const id=workspace.value,source=document.getElementById(sources[id])
 model.replaceChildren()
 if(source){
  source.dispatchEvent(new Event('gfem:populate'))
  for(const child of source.children){
   if(child.disabled||child.value==='external')continue
   const copy=child.cloneNode(true)
   for(const item of copy.querySelectorAll('option:disabled'))item.remove()
   if(copy.tagName!=='OPTGROUP'||copy.children.length)model.append(copy)
  }
  if([...model.options].some(o=>o.value===source.value))model.value=source.value
 }else for(const [key,name] of standalone[id])model.add(new Option(name,key))
 q('Download').hidden=id!=='import'
 q('Open').textContent=id==='project'?'Add to Project':'Open'
}
workspace.onchange=chooseWorkspace
q('Download').onclick=()=>document.getElementById('import').dispatchEvent(new CustomEvent('gfem:open-example',{detail:'download'}))
q('Open').onclick=()=>{
 const id=workspace.value,key=model.value,source=document.getElementById(sources[id])
 if(!key)return
 GFEMPages.close(view)
 const tab=document.querySelector('#pages [data-page='+id+']')
 if(!tab.classList.contains('on'))tab.click()
 if(source){
  if(source.disabled||source.closest('[inert]'))return
  source.value=key
  if(id!=='project')return source.dispatchEvent(new Event('change',{bubbles:true}))
 }
 document.getElementById(id).dispatchEvent(new CustomEvent('gfem:open-example',{detail:key}))
}
play.onclick=()=>{loop=!loop;update()}
q('Editor').onclick=()=>GFEMPages.close(view)
q('Live').onclick=()=>{
 GFEMPages.close(view)
 release()
 globalThis.openGFEMShader(selected)
}
trigger.onclick=()=>{
 const id=document.querySelector('#pages .on').dataset.page
 workspace.value=sources[id]||standalone[id]?id:'geometry'
 chooseWorkspace()
 GFEMPages.open(view,'Examples')
 update()
 try{localStorage.setItem('gfem-examples-seen','1')}catch{}
}
// Release the recording on Back, module navigation, nested subpages or a tab
// switch. Only opening a model explicitly changes the editor.
new MutationObserver(update).observe(view,{attributes:true,attributeFilter:['open','hidden']})
document.addEventListener('visibilitychange',update)
window.addEventListener('pagehide',release)
window.addEventListener('pageshow',update)
motion.addEventListener('change',()=>{if(motion.matches){loop=false;update()}})

function route(){
 const match=/^#examples(?:\/(enamel|film))?$/.exec(location.hash)
 if(!match){
  if(view.open)GFEMPages.close(view)
  return
 }
 if(match[1])selected=match[1]
 if(view.open&&!view.hidden)update()
 else trigger.click()
}
function firstVisit(){
 if(location.protocol!=='https:'||!location.hostname.endsWith('.github.io')||
    document.documentElement.dataset.startMedia||document.documentElement.dataset.demo)return false
 try{
  return !localStorage.getItem('gfem-examples-seen')&&
         GFEMProject.storedValue(localStorage,'gfem-project-v1')===null
 }catch{return false}
}
window.addEventListener('hashchange',route)
if(location.hash)route()
else if(firstVisit())trigger.click()
})()
