;(()=>{
'use strict'
const work=document.getElementById('pjwork'),aside=work.querySelector('aside')
const outline=document.getElementById('pjtasks')
if(!aside.id)aside.id='pjsidebar'

// All vertical dividers share one width. Keep the previous Project key so
// saved layouts survive the transition. The two model trees share their split.
function splitter(panel,vertical,label,min,existing){
 const handle=existing||document.createElement('div')
 const container=panel.parentElement
 const axis=vertical?'width':'height',pointer=vertical?'clientX':'clientY'
 const previous=vertical?'ArrowLeft':'ArrowUp',next=vertical?'ArrowRight':'ArrowDown'
 const owner=work.closest('main')
 const prop=vertical?'--pane':'--tree-height'
 const key='gfem-project-split-'+axis
 if(!existing){
  handle.id=vertical?'pjwidth':'pjheight'
  handle.className='pjsplit'
  panel.after(handle)
 }
 handle.tabIndex=0
 handle.title=label+' · Drag or use arrow keys. Double-click or press Enter to reset.'
 handle.setAttribute('role','separator')
 handle.setAttribute('aria-label',label)
 handle.setAttribute('aria-controls',panel.id)
 handle.setAttribute('aria-orientation',vertical?'vertical':'horizontal')
 handle.setAttribute('aria-valuemin',min)
 let drag,max
 const size=()=>Math.round(panel.getBoundingClientRect()[axis])
 function sync(){
  if(!handle.getClientRects().length)return
  // Leave room for the scene when the window narrows. The stacked outline
  // uses its sidebar as the available height, excluding the scene below it.
  const w=container.clientWidth
  const room=vertical?w-366:container.clientHeight-175
  max=Math.max(min,Math.round(Math.min((vertical?w:container.clientHeight)*.6,room)))
  const actual=size()
  handle.setAttribute('aria-valuemax',max)
  handle.setAttribute('aria-valuenow',actual)
  handle.setAttribute('aria-valuetext',actual+' pixels')
 }
 function resize(value){
  const amount=Math.max(min,Math.min(max,value))
  owner.style.setProperty(prop,vertical?amount+'px':100*amount/container.clientHeight+'%')
 }
 function save(){
  const value=owner.style.getPropertyValue(prop)
  try{
   // An empty current value records a reset and hides any older divider.
   localStorage.setItem(key,value)
  }catch{} // A local HTML file can have storage disabled.
  if(panel.classList.contains('sSettings'))window.dispatchEvent(new Event('resize'))
 }
 try{
  const value=!existing&&GFEMProject.storedValue(localStorage,key)
  if(value && (vertical?/^\d+(\.\d+)?px$/:/^\d+(\.\d+)?%$/).test(value))owner.style.setProperty(prop,value)
 }catch{}
 function reset(){owner.style.removeProperty(prop);save()}
 handle.ondblclick=reset
 handle.onkeydown=e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return
  if(e.key==='Enter')reset()
  else if([previous,next,'Home','End'].includes(e.key)){
   sync()
   const step=e.shiftKey?1:existing?12:10
   resize(e.key==='Home'?min:e.key==='End'?max:size()+(e.key===previous?-step:step))
   save()
  }else return
  e.preventDefault()
  e.stopPropagation()
 }
 handle.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||drag)return
  sync()
  drag={id:e.pointerId,start:e[pointer],size:size()}
  handle.setPointerCapture(e.pointerId)
  handle.focus({preventScroll:true})
  handle.classList.add('dragging')
 }
 handle.onpointermove=e=>{
  if(drag?.id===e.pointerId)resize(drag.size+e[pointer]-drag.start)
 }
 handle.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  drag=null
  handle.classList.remove('dragging')
  save()
 }
 const observer=new ResizeObserver(sync)
 observer.observe(container)
 observer.observe(panel)
 if(!vertical)observer.observe(document.getElementById(panel===outline?'pjpanel':'detailsBody'))
}
splitter(aside,true,'Sidebar width',295)
splitter(outline,false,'Outline height',90)
splitter(document.getElementById('tree'),false,'Resize details panel',90,document.getElementById('vsplit'))
splitter(document.getElementById('outline'),true,'Resize model builder',295,document.getElementById('hsplit'))
splitter(document.getElementById('elsettings'),true,'Resize editor',295,document.getElementById('elgrip'))
for(const panel of document.querySelectorAll('.sp-main aside,.gg-inspector')){
 const handle=document.createElement('div')
 handle.className='sDivider'
 panel.id=panel.closest('section').id+'-settings'
 panel.after(handle)
}
for(const panel of document.querySelectorAll('.sSettings,.sp-main aside,.gg-inspector')){
 splitter(panel,true,'Settings width',295,panel.nextElementSibling)
}
})()
