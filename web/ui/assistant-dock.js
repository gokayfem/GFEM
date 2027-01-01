// A sibling of both main and the subpage stack. Never reparent the conversation.
;(()=>{
'use strict'
globalThis.createGFEMDock=function(){
 const bar=document.getElementById('titlebar')
 const toggle=document.createElement('button')
 toggle.id='gfemAssistant'
 toggle.type='button'
 toggle.setAttribute('aria-controls','gfemChat')
 toggle.title='Toggle assistant'
 toggle.innerHTML='<svg class="ico" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2.5h12v9H8l-4 2.5v-2.5H2zM5 6h6M5 8.5h3" stroke="currentColor" stroke-width="1.35" fill="none" stroke-linejoin="round"/></svg><span>Assistant</span>'
 toggle.setAttribute('aria-label','Toggle Assistant')
 bar.insertBefore(toggle,document.getElementById('help'))
 const root=document.createElement('aside')
 root.id='gfemChat'
 root.setAttribute('aria-label','GFEM Assistant')
 root.hidden=true
 root.innerHTML=`
  <div class="agent-grip" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Assistant width" title="Drag or use arrow keys to resize. Double-click to reset."></div>
  <div class="agent-heading">
   <strong>Assistant</strong><span data-ref="status" role="status"></span>
   <button data-ref="connect" hidden>Connect OMP</button><button data-ref="disconnect" hidden>Disconnect</button>
   <button class="agent-hide" aria-label="Collapse assistant" title="Collapse">›</button>
  </div>
  <div class="agent-scope"><div data-ref="context"></div><div data-ref="pins"></div></div>
  <div data-ref="log" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversation" tabindex="0"></div>
  <div class="agent-footer">
   <div data-ref="suggestions"></div>
   <button data-ref="critique" class="gs-critique" type="button" hidden title="Attach Front, Right, Top and Iso views to an editable message">Critique / refine · 4 views</button>
   <div data-ref="provider" role="status" hidden></div>
   <div class="agent-box">
    <input data-ref="files" type="file" multiple hidden accept="image/png,image/jpeg,image/webp" aria-label="Reference images">
    <div data-ref="references" class="agent-images"></div>
    <small data-ref="imageHint" role="status" hidden></small>
    <textarea data-ref="composer" aria-label="Message the assistant" rows="3"></textarea>
    <div class="agent-controls">
     <select data-ref="mode" aria-label="Assistant permissions"><option value="ask">Ask</option><option value="review" selected>Review</option></select>
     <button data-ref="attach" type="button" title="Attach up to three reference images">+ Image</button>
     <button data-ref="stop" hidden>Stop</button><button data-ref="send" class="primary">Send ↵</button>
    </div>
   </div>
  </div>`
 document.body.append(root)
 const access=document.createElement('label')
 access.hidden=true
 access.id='gfemMcpAccess'
 access.innerHTML='<input type="checkbox"> Allow MCP'
 bar.insertBefore(access,toggle)
 const ui={root,toggle,open,external:access.querySelector('input')}
 for(const item of root.querySelectorAll('[data-ref]'))ui[item.dataset.ref]=item
 const grip=root.querySelector('.agent-grip')
 let width=380
 try{width=Math.max(320,Math.min(640,Number(localStorage.getItem('gfem-chat-width'))||380))}catch{}
 function resize(px){
  const max=Math.max(320,Math.min(640,window.innerWidth-770))
  width=Math.round(Math.max(320,Math.min(max,px)))
  document.body.style.setProperty('--agent-width',width+'px')
  grip.setAttribute('aria-valuemin','320');grip.setAttribute('aria-valuemax',max)
  grip.setAttribute('aria-valuenow',width)
 }
 function save(){
  try{localStorage.setItem('gfem-chat-width',String(width))}catch{}
 }
 function open(on=true){
  if(root.hidden===!on)return
  root.hidden=!on
  document.body.classList.toggle('withAgent',on)
  toggle.setAttribute('aria-expanded',String(on))
  if(on)resize(width)
  else if(root.contains(document.activeElement))toggle.focus()
 }
 toggle.setAttribute('aria-expanded','false')
 toggle.onclick=()=>{open(root.hidden);if(!root.hidden)ui.composer.focus()}
 root.querySelector('.agent-hide').onclick=()=>open(false)
 root.addEventListener('keydown',e=>{
  e.stopPropagation()
  if(e.key==='Escape'&&!e.isComposing){e.preventDefault();open(false)}
 })
 grip.onpointerdown=e=>{
  if(e.button!==0)return
  grip.setPointerCapture(e.pointerId)
  e.preventDefault()
 }
 grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))resize(window.innerWidth-e.clientX)}
 grip.onlostpointercapture=save
 grip.ondblclick=()=>{resize(380);save()}
 grip.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Enter'].includes(e.key))return
  e.preventDefault()
  resize(e.key==='Enter'?380:width+(e.key==='ArrowLeft'?16:-16))
  save()
 }
 window.addEventListener('resize',()=>{if(!root.hidden)resize(width)})
 return ui
}
})()
