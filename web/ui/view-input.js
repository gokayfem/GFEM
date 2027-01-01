// Keyboard and two-finger camera control shared by the 3D viewports.
// orbit(dx,dy) and pan(dx,dy) take CSS pixels of an equivalent drag.
// zoom(factor,x,y) scales about a point in canvas CSS pixels.
// Modified chords and the letter shortcuts owned by each workspace pass through.
function viewInput(canvas,{orbit,pan,zoom,begin,probe,label,signal,touch=()=>true}){
 const listen=(target,type,fn,capture=false)=>target.addEventListener(type,fn,{capture,signal})
 const center=()=>[canvas.clientWidth/2,canvas.clientHeight/2]
 if(canvas.tabIndex<0)canvas.tabIndex=0
 canvas.classList.add('viewInput')
 if(!canvas.getAttribute('aria-label'))canvas.setAttribute('aria-label',label||'3D view')
 canvas.setAttribute('role','application')
 canvas.setAttribute('aria-roledescription','3D view')
 canvas.setAttribute('aria-description','Arrow keys orbit. '+(pan?'Shift and arrow keys pan. ':'')+'Plus and minus zoom.'+
  (probe?' Enter probes the element at the center. P opens the element number field. Brackets step through elements.':''))

 let field,live,last=-1
 function announce(text){
  if(!live){
   live=document.createElement('span')
   live.className='viewLive'
   live.setAttribute('aria-live','polite')
   canvas.after(live)
  }
  live.textContent=text||''
 }
 function select(index){
  const text=probe.select(index)
  if(text==null)return false
  last=index
  announce(text)
  return true
 }
 function closeField(refocus=true){
  if(!field)return
  const box=field
  field=null
  box.remove()
  if(refocus)canvas.focus({preventScroll:true})
 }
 function openField(){
  const count=probe.count()
  if(!count)return
  closeField(false)
  field=document.createElement('form')
  field.className='viewProbe'
  field.setAttribute('aria-label','Probe element')
  const caption=document.createElement('label'),input=document.createElement('input')
  input.type='number';input.min=1;input.max=count;input.step=1;input.required=true
  input.value=Math.min(count,Math.max(0,probe.current?.()??last)+1)
  input.title='Element 1–'+count+' · Enter probes, Escape closes'
  caption.append('Element (1–'+count+') ',input)
  field.append(caption)
  field.onsubmit=e=>{
   e.preventDefault()
   if(select(input.valueAsNumber-1))closeField()
  }
  field.onkeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeField()}
  }
  field.onfocusout=e=>{if(field&&!field.contains(e.relatedTarget))closeField(false)}
  canvas.after(field)
  input.focus({preventScroll:true})
  input.select()
 }

 const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
 listen(canvas,'keydown',e=>{
  if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
  const d=arrows[e.key]
  if(d){
   if(e.shiftKey&&pan)pan(d[0]*24,d[1]*24)
   else if(orbit&&!e.shiftKey)orbit(d[0]*15,d[1]*15)
   else return
  }else if(e.key==='+'||e.key==='=')zoom(1.25,...center())
  else if(e.key==='-'||e.key==='_')zoom(.8,...center())
  else if(probe&&!e.shiftKey&&e.key==='Enter'){
   const hit=probe.center()
   if(hit){last=hit.index;announce(hit.text)}
  }else if(probe&&!e.shiftKey&&(e.key==='p'||e.key==='P'))openField()
  else if(probe&&(e.key===']'||e.key==='[')){
   const count=probe.count()
   if(count){
    const from=probe.current?.()??last
    select(from<0?(e.key===']'?0:count-1):(from+(e.key===']'?1:-1)+count)%count)
   }
  }else return
  e.preventDefault()
 })

 // Two touches pan with their midpoint and zoom with their spacing.
 const touches=new Map()
 let gesture=false,previous
 const measure=()=>{
  const [a,b]=touches.values()
  return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))}
 }
 const swallow=e=>{e.preventDefault();e.stopImmediatePropagation()}
 canvas.style.touchAction='none'
 listen(canvas,'pointerdown',e=>{
  if(e.pointerType!=='touch')return
  if(e.isPrimary){touches.clear();gesture=false}
  if(!touches.size&&!touch())return
  touches.set(e.pointerId,[e.clientX,e.clientY])
  if(touches.size<2)return
  swallow(e)
  if(!gesture){gesture=true;begin?.()}
  try{canvas.setPointerCapture(e.pointerId)}catch{}
  previous=measure()
 },true)
 listen(canvas,'pointermove',e=>{
  if(!touches.has(e.pointerId))return
  touches.set(e.pointerId,[e.clientX,e.clientY])
  if(!gesture)return
  swallow(e)
  if(touches.size<2)return
  const now=measure(),box=canvas.getBoundingClientRect()
  pan?.(now.x-previous.x,now.y-previous.y)
  zoom(now.d/previous.d,now.x-box.left,now.y-box.top)
  previous=now
 },true)
 for(const type of ['pointerup','pointercancel'])listen(canvas,type,e=>{
  if(!touches.delete(e.pointerId))return
  if(!gesture)return
  swallow(e)
  if(touches.size>1)previous=measure()
  if(!touches.size)gesture=false
 },true)
}
