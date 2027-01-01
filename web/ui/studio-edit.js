;(()=>{
'use strict'
function depth(a,b,c,x,y){
 const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx
 if(!det)return -Infinity
 const u=((x-a[0])*cy-(y-a[1])*cx)/det,v=(bx*(y-a[1])-by*(x-a[0]))/det
 if(u< -1e-8||v< -1e-8||u+v>1+1e-8)return -Infinity
 return a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])
}
// Test occlusion at the snapped point so silhouettes are pickable from outside.
function pick({mesh,scene,solo},points,x,y,mode){
 const nearby=[],hits=[],radius=mode==='Face'?0:10
 let nearest=-Infinity,face
 for(let f=0;f<mesh.triangles.length;f++){
  if(solo&&mesh.faceObjects[f]!==scene.active)continue
  const tri=mesh.triangles[f],a=points[tri[0]],b=points[tri[1]],c=points[tri[2]]
  if(Math.min(a[0],b[0],c[0])>x+radius||Math.max(a[0],b[0],c[0])<x-radius||
     Math.min(a[1],b[1],c[1])>y+radius||Math.max(a[1],b[1],c[1])<y-radius)continue
  if(mode==='Face'){
   const z=depth(a,b,c,x,y)
   if(z>nearest){nearest=z;face=f}
   continue
  }
  nearby.push([a,b,c])
  if(mesh.faceObjects[f]!==scene.active)continue
  for(let n=0;n<3;n++){
   const i=tri[n],j=tri[(n+1)%3],p=points[i],q=points[j]
   const dx=q[0]-p[0],dy=q[1]-p[1],len=dx*dx+dy*dy
   const edge=mode==='Edge'
   if(edge&&!len)continue
   const t=edge?Math.max(0,Math.min(1,((x-p[0])*dx+(y-p[1])*dy)/len)):0
   const u=p[0]+t*dx,v=p[1]+t*dy,d=(u-x)**2+(v-y)**2
   if(d<=radius*radius)hits.push({ids:edge?[i,j]:[i],u,v,d,z:p[2]+t*(q[2]-p[2])})
  }
 }
 if(mode==='Face')return mesh.faceObjects[face]===scene.active?mesh.triangles[face]:null
 hits.sort((a,b)=>a.d-b.d||b.z-a.z)
 return hits.find(h=>!nearby.some(([a,b,c])=>depth(a,b,c,h.u,h.v)>h.z+1e-7))?.ids
}
globalThis.createStudioEdit=function(api,host){
 const canvas=host.querySelector('canvas'),hint=host.querySelector('.gg-hint')
 const bar=document.createElement('div')
 bar.className='gs-edit'
 bar.style.cssText='position:absolute;bottom:8px;left:50%;transform:translateX(-50%);width:max-content;max-width:96%;background:#f5f9fcf5;border:1px solid #bccdd9;border-radius:7px;padding:5px 8px;font-size:12px;text-align:center'
 bar.innerHTML='<select aria-label="Mesh element"><option>Vertex</option><option>Edge</option><option>Face</option></select> Drag to move · Shift + drag to pan · Esc to cancel<div></div>'
 const mode=bar.querySelector('select')
 const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg')
 overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
 overlay.innerHTML='<path stroke="#ff9015" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="#ff901555"/>'
 const path=overlay.firstChild
 path.style.fill='#ff901555'
 bar.hidden=true
 host.append(overlay,bar)
 let drag,frame,points
 function mark(coords){
  path.setAttribute('d',coords?'M'+coords.map(([x,y])=>x+' '+y).join('L')+['','l0 0','','Z'][coords.length]:'')
  path.style.strokeWidth=coords?.length===1?'10px':'4px'
 }
 function clear(){
  cancelAnimationFrame(frame)
  mark()
 }
 function cancel(){
  clear()
  if(drag&&api.read().mesh===drag.mesh)drag.view.set(drag.mesh,true)
  drag=null
 }
 window.addEventListener('gfem:geometry',()=>{
  cancel()
  points=null
  bar.hidden=api.tool()!=='edit'
  if(bar.hidden)return
  if(hint)hint.hidden=true
  canvas.style.cursor='crosshair'
  const {scene}=api.read(),obj=scene.objects[scene.active]
  bar.lastElementChild.textContent=obj.recipe.kind!=='mesh'||obj.modifiers?.length?
   'First edit bakes the active shape into a mesh and clears its modifiers. Undo restores both.':''
 })
 canvas.addEventListener('geometry-camera',()=>{points=null;if(!drag)mark()})
 mode.onchange=clear
 function target(e,state){
  const rect=canvas.getBoundingClientRect()
  points??=state.mesh.vertices.map(p=>state.view.project(p))
  return pick(state,points,e.clientX-rect.left,e.clientY-rect.top,mode.value)
 }
 canvas.addEventListener('pointerdown',e=>{
  if(bar.hidden||e.button||e.shiftKey)return
  e.preventDefault()
  e.stopImmediatePropagation()
  if(drag)return
  clear()
  try{
   api.guard()
   const state=api.read(),{mesh,scene}=state,range=mesh.ranges[scene.active]
   if(!range?.faceCount)throw Error('Select a visible surface to edit.')
   const ids=target(e,state)
   if(!ids)return api.status('Drag a visible '+mode.value.toLowerCase()+' on the active object.')
   canvas.setPointerCapture(e.pointerId)
   drag={...state,range,ids,start:e,preview:{...mesh,gradients:[],vertices:mesh.vertices.slice()}}
   mark(ids.map(i=>points[i]))
  }catch(err){cancel();api.status(err.message,true)}
 },true)
 function move(e){
  const {mesh,view,preview,start,ids}=drag
  const dx=e.clientX-start.clientX,dy=e.clientY-start.clientY
  const origin=view.unproject(0,0,0),delta=view.unproject(dx,dy,0).map((v,i)=>v-origin[i])
  for(const id of ids)preview.vertices[id]=mesh.vertices[id].map((v,i)=>v+delta[i])
  view.set(preview,true)
  mark(ids.map(i=>view.project(preview.vertices[i])))
  return Math.hypot(dx,dy)>=1
 }
 canvas.addEventListener('pointermove',e=>{
  if(bar.hidden||drag&&drag.start.pointerId!==e.pointerId)return
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{
   if(drag)return move(e)
   const state=api.read()
   const ids=e.buttons||e.shiftKey||state.locked?null:target(e,state)
   mark(ids?.map(i=>points[i]))
  })
 })
 canvas.addEventListener('pointerleave',()=>{if(!drag)clear()})
 canvas.addEventListener('pointerup',e=>{
  if(drag?.start.pointerId!==e.pointerId)return
  e.stopImmediatePropagation()
  try{
   clear()
   api.guard()
   const {scene,range,preview,version}=drag
   if(version!==api.read().version||!move(e))return cancel()
   const next=structuredClone(scene),index=scene.active,obj=next.objects[index]
   const {start,count,faceStart,faceCount}=range
   const vertices=preview.vertices.slice(start,start+count).map(p=>GFEMScene.toLocal(scene,index,p))
   const triangles=preview.triangles.slice(faceStart,faceStart+faceCount).map(t=>t.map(i=>i-start))
   obj.recipe={kind:'mesh',name:obj.recipe.name||'Mesh',vertices,triangles}
   obj.modifiers=[]
   api.commit(next)
   drag=null
   clear()
  }catch(err){cancel();api.status(err.message,true)}
 },true)
 for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
  if(drag?.start.pointerId===e.pointerId)cancel()
 })
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&drag)cancel()})
}
})()
