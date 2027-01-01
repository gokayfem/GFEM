;(()=>{
'use strict'
const examples={
 enamel:{
  title:'Lagoon enamel',category:'Displacement field',
  note:'A titanium finish gives way to a color map of displacement magnitude as the load rises.',
  alt:'Steel rotor with a titanium finish and a blue-to-orange displacement field.'
 },
 film:{
  title:'Oxide film',category:'GLSL surface color',
  note:'Displacement and viewing angle tint the reflected light. The iridescence is artistic and has no numerical scale.',
  alt:'Steel rotor with an iridescent surface.'
 }
}
const trigger=document.getElementById('examplesOpen')
const view=document.createElement('dialog')
view.id='shaderGallery'
view.setAttribute('aria-label','Shader examples')
view.innerHTML=`<div class="sgList" role="group" aria-label="Shader examples">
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
play.onclick=()=>{loop=!loop;update()}
q('Editor').onclick=()=>GFEMPages.close(view)
q('Live').onclick=()=>{
 GFEMPages.close(view)
 release()
 globalThis.openGFEMShader(selected)
}
trigger.onclick=()=>{
 GFEMPages.open(view,'Examples')
 update()
 try{localStorage.setItem('gfem-examples-seen','1')}catch{}
}
// Release the recording on Back, module navigation, nested subpages or a tab
// switch. The editor and its studies are never modified by the gallery.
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
