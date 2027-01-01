;(()=>{
'use strict'
// Interpolate depth at the cursor, including triangles that cross in projection.
function pick(mesh,view,x,y){
 const points=mesh.vertices.map(p=>view.project(p))
 let depth=-Infinity,index
 mesh.triangles.forEach(([i,j,k],face)=>{
  const a=points[i],b=points[j],c=points[k]
  const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1]
  const det=bx*cy-by*cx
  if(!det)return
  const u=((x-a[0])*cy-(y-a[1])*cx)/det,v=(bx*(y-a[1])-by*(x-a[0]))/det
  if(u<0||v<0||u+v>1)return
  const z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])
  if(z>=depth){depth=z;index=mesh.faceObjects[face]}
 })
 return index
}
const fields={move:'position',rotate:'rotation',scale:'scale'}
const zero=[0,0,0]
function element(parent,name,attrs){
 const el=document.createElementNS('http://www.w3.org/2000/svg',name)
 for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value)
 parent.append(el)
 return el
}
globalThis.createStudioGizmo=function(api,host){
 const canvas=host.querySelector('canvas')
 const svg=element(host,'svg',{class:'gs-gizmo',width:'100%',height:'100%'})
 svg.style.cssText='position:absolute;inset:0;pointer-events:none;touch-action:none;user-select:none'
 let ready=false,click,drag
 canvas.addEventListener('pointerdown',e=>{
  if(ready&&!e.button&&!e.shiftKey&&!['edit','sculpt'].includes(api.tool()))click=e
 })
 canvas.addEventListener('pointermove',e=>{
  if(click?.pointerId===e.pointerId&&Math.hypot(e.clientX-click.clientX,e.clientY-click.clientY)>4)click=null
 })
 canvas.addEventListener('lostpointercapture',()=>{click=null})
 canvas.addEventListener('pointerup',e=>{
  if(click?.pointerId!==e.pointerId)return
  click=null
  const {mesh,view,scene,locked}=api.read()
  if(api.read().solo||locked||!mesh?.faceObjects||['edit','sculpt'].includes(api.tool()))return
  const rect=canvas.getBoundingClientRect()
  const i=pick(mesh,view,e.clientX-rect.left,e.clientY-rect.top)
  try{if(i!=null&&i!==scene.active)api.select(i)}catch(err){api.status(err.message,true)}
 })
 function draw(){
  if(!ready||drag)return
  svg.replaceChildren()
  const tool=api.tool()
  if(!fields[tool])return
  const {scene,mesh,view,locked,version}=api.read()
  if(locked||!scene||!mesh)return
  const index=scene.active??0,obj=scene.objects[index],range=mesh.ranges?.[index]
  if(mesh.ranges&&!range)return
  const world=p=>GFEMScene.toWorld(scene,index,p)
  const [x,y]=view.project(world(zero))
  const group=element(svg,'g',{transform:'translate('+x+' '+y+')'})
  const used=[]
  for(let i=0;i<3;i++){
   // Position is expressed in parent coordinates, scale in local coordinates.
   const unit=zero.map((_,j)=>Number(i===j))
   let end
   if(tool==='move')end=GFEMScene.toWorld(scene,obj.parent,unit.map((v,j)=>v+(obj.position?.[j]||0)))
   else if(tool==='rotate'){
    // Only later Euler rotations affect this rotation axis.
    const objects=scene.objects.slice()
    objects[index]={...obj,scale:undefined,rotation:obj.rotation?.map((v,j)=>j>i?v:0)}
    end=GFEMScene.toWorld({objects},index,unit)
   }else end=world(unit)
   const [a,b]=view.project(end),length=Math.hypot(a-x,b-y)
   let angle=Math.atan2(b-y,a-x)
   if(length<1e-7)angle=-Math.PI*.75
   while(used.some(t=>Math.cos(angle-t)>.93))angle+=.48
   used.push(angle)
   const dx=Math.cos(angle),dy=Math.sin(angle),color=['#c33c46','#15804c','#2268cd'][i]
   const axis='XYZ'[i]
   const handle=element(group,'g',{'data-axis':axis,style:'pointer-events:all;cursor:grab'})
   element(handle,'title',{}).textContent=tool+' '+axis+' · drag outward to increase'
   const shaft=element(handle,'g',{transform:'rotate('+angle*180/Math.PI+')'})
   for(const [stroke,width] of [['transparent',18],['white',5],[color,3]])
    element(shaft,'line',{x1:9,x2:67,stroke,'stroke-width':width})
   const d=tool==='move'?'M76 0L60 -7V7Z':tool==='scale'?'M60 -7H74V7H60Z':'M67 -8a8 8 0 1 1 -0.01 0ZM67 -4a4 4 0 1 0 .01 0Z'
   element(shaft,'path',{d,style:'fill:'+color,stroke:'white','fill-rule':'evenodd'})
   element(handle,'text',{x:87*dx,y:87*dy+4,fill:color,'text-anchor':'middle',style:'font:bold 13px sans-serif;stroke:white;stroke-width:3;paint-order:stroke'}).textContent=axis
   handle.addEventListener('pointerdown',e=>{
    if(e.button||drag||api.tool()!==tool)return
    try{api.guard()}catch(err){return api.status(err.message,true)}
    e.preventDefault()
    svg.setPointerCapture(e.pointerId)
    const next=structuredClone(scene),field=fields[tool]
    const values=next.objects[index][field]??=(tool==='scale'?[1,1,1]:zero.slice())
    const start=values[i]
    const label=element(svg,'text',{x:x+12,y:y-12,fill:color,style:'font:bold 14px sans-serif;stroke:white;stroke-width:4;paint-order:stroke'})
    drag={id:e.pointerId,next,version,tool,update(event){
     const delta=(event.clientX-e.clientX)*dx+(event.clientY-e.clientY)*dy
     values[i]=tool==='scale'?start*Math.exp(delta/100):start+delta/(tool==='move'&&length>1e-7?length:1)
     if(tool==='move')group.setAttribute('transform','translate('+(x+delta*dx)+' '+(y+delta*dy)+')')
     label.textContent=axis+' '+Number(values[i].toFixed(3))+(tool==='rotate'?'°':tool==='scale'?'×':' mm')
     return values[i]!==start
    }}
   })
  }
  element(group,'circle',{r:5,fill:'white',stroke:'#203f58','stroke-width':2})
 }
 svg.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)drag.update(e)})
 svg.addEventListener('pointerup',e=>{
  if(drag?.id!==e.pointerId)return
  const current=drag
  drag=null
  try{
   if(current.update(e)&&api.read().version===current.version&&api.tool()===current.tool){
    api.guard()
    api.commit(current.next)
   }
  }catch(err){api.status(err.message,true)}
  draw()
 })
 function cancel(){drag=null;draw()}
 svg.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)cancel()})
 window.addEventListener('keydown',e=>{if(drag&&e.key==='Escape')cancel()})
 window.addEventListener('gfem:geometry',()=>{ready=true;cancel()})
 canvas.addEventListener('geometry-camera',draw)
 return draw
}
})()
