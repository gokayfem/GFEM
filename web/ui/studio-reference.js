;(()=>{
'use strict'
// Keep reference pixels in the viewport DOM, outside the scene and export canvas.
globalThis.createStudioReference=function(api,host,button){
 const picker=document.createElement('input')
 picker.type='file'
 picker.accept='image/png,image/jpeg,image/webp'
 button.onclick=()=>picker.click()
 const bar=document.createElement('div')
 bar.style.cssText='position:absolute;z-index:3;bottom:32px;left:50%;transform:translateX(-50%);display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;width:max-content;max-width:95%;padding:5px;background:#f5f8fb;border:1px solid #cfdae4;border-radius:6px;font-size:12px'
 bar.innerHTML='<button type="button" title="Toggle dragging the reference image">Move</button><label>Scale <input type="range" min="10" max="400" value="100"></label><label>Opacity <input type="range" min="0" max="100" value="45"></label><button type="button">Clear</button>'
 const [move,clear]=bar.querySelectorAll('button')
 const [scale,opacity]=bar.querySelectorAll('input')
 for(const input of [scale,opacity])input.style.cssText='width:80px;vertical-align:middle;padding:0'
 let image,drag,version=0,x,y
 function draw(){
  image.style.left=x+'%'
  image.style.top=y+'%'
  image.style.transform='translate(-50%,-50%) scale('+scale.value/100+')'
  image.style.opacity=opacity.value/100
 }
 scale.oninput=opacity.oninput=draw
 function movable(on){
  move.setAttribute('aria-pressed',String(on))
  move.textContent=on?'Done':'Move'
  image.style.pointerEvents=on?'auto':'none'
  drag=null
 }
 move.onclick=()=>movable(move.getAttribute('aria-pressed')!=='true')
 clear.onclick=()=>{
  version++
  image.remove()
  image=null
  bar.remove()
  drag=null
 }
 picker.onchange=async()=>{
  const file=picker.files[0]
  if(!file)return
  picker.value=''
  const id=++version
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))return api.status('Choose a PNG, JPEG or WebP image.',true)
  const next=new Image()
  next.src=URL.createObjectURL(file)
  try{await next.decode()}
  catch{
   if(id===version)api.status('Could not open this reference image.',true)
   return
  }finally{URL.revokeObjectURL(next.src)}
  if(id!==version)return
  image?.remove()
  image=next
  image.alt='Reference: '+file.name
  image.draggable=false
  image.style.cssText='position:absolute;width:80%;height:80%;object-fit:contain;cursor:move;touch-action:none;user-select:none'
  image.onpointerdown=e=>{
   if(e.button||drag)return
   image.setPointerCapture(e.pointerId)
   drag={id:e.pointerId,x,y,left:e.clientX,top:e.clientY}
  }
  image.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return
   x=Math.max(0,Math.min(100,drag.x+100*(e.clientX-drag.left)/host.clientWidth))
   y=Math.max(0,Math.min(100,drag.y+100*(e.clientY-drag.top)/host.clientHeight))
   draw()
  }
  image.onlostpointercapture=()=>{drag=null}
  x=y=50
  scale.value=100
  opacity.value=45
  movable(false)
  draw()
  host.querySelector('canvas').after(image)
  host.append(bar)
 }
}
})()
