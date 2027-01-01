;(()=>{
'use strict'
const sub=(a,b)=>a.map((v,i)=>v-b[i])
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
function hit({vertices,triangles},view,x,y,only){
 const points=vertices.map(p=>view.project(p))
 let depth=-Infinity,face
 for(let f=only?only.faceStart:0;f<(only?only.faceStart+only.faceCount:triangles.length);f++){
  const [i,j,k]=triangles[f],a=points[i],b=points[j],c=points[k]
  const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx
  if(!det)continue
  const u=((x-a[0])*cy-(y-a[1])*cx)/det,v=(bx*(y-a[1])-by*(x-a[0]))/det
  if(u<0||v<0||u+v>1)continue
  const z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])
  if(z>=depth){face=f;depth=z}
 }
 return {face,depth}
}
function dab(s,x,y){
 const {view,preview,range,brush,strength,radius}=s
 const {vertices,triangles}=preview,{start,count,faceStart,faceCount}=range
 const {face,depth}=hit(preview,view,x,y,s.solo?range:null)
 if(face==null||face<faceStart||face>=faceStart+faceCount)return
 const center=view.unproject(x,y,depth),r=Math.hypot(...sub(view.unproject(x+radius,y,depth),center))
 const [a,b,c]=triangles[face].map(i=>vertices[i])
 const [i,j,k]=sub(b,a),[u,v,w]=sub(c,a),n=[j*w-k*v,k*u-i*w,i*v-j*u]
 const sign=dot(n,sub(view.unproject(x,y,depth+1),center))<0?-1:1
 const length=Math.hypot(...n)
 if(!length)return
 const normal=n.map(d=>d*sign/length)
 const changes=[]
 for(let id=start;id<start+count;id++){
  const p=vertices[id],offset=sub(center,p)
  const falloff=1-dot(offset,offset)/(r*r)
  if(falloff<=0)continue
  let delta
  if(brush==='Smooth'){
   const neighbors=s.neighbors.get(id)
   if(!neighbors)continue
   const mean=[0,0,0]
   for(const other of neighbors)for(let d=0;d<3;d++)mean[d]+=vertices[other][d]/neighbors.size
   delta=sub(mean,p)
  }else if(brush==='Pinch'){
   const along=dot(offset,normal)
   delta=offset.map((d,l)=>(d-along*normal[l])*.5)
  }else delta=normal.map(d=>d*r*(brush==='Deflate'?-.2:.2))
  const next=p.map((d,l)=>d+delta[l]*strength*falloff*falloff)
  if(next.some((d,l)=>d!==p[l]))changes.push([id,next])
 }
 for(const [id,p] of changes)vertices[id]=p
 if(changes.length)s.changed=true
}
globalThis.createStudioSculpt=function(api,host){
 const canvas=host.querySelector('canvas'),hint=host.querySelector('.gg-hint')
 const bar=document.createElement('div'),ring=document.createElement('div')
 bar.className='gs-sculpt'
 bar.style.cssText='position:absolute;bottom:8px;left:50%;transform:translateX(-50%);width:max-content;max-width:96%;background:#f5f9fcf5;border:1px solid #bccdd9;border-radius:7px;padding:5px 8px;font-size:12px;text-align:center'
 bar.innerHTML=`<div style="display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px">
 <select aria-label="Sculpt brush"><option>Inflate</option><option>Deflate</option><option>Pinch</option><option>Smooth</option></select>
 <label>Radius <input style="width:58px" type="number" required min="2" max="500" value="55"> px</label>
 <label>Strength <input style="width:54px" type="number" required min="1" max="100" value="35"> %</label>
 </div><div style="margin-top:3px"></div>`
 const brush=bar.querySelector('select'),[radius,strength]=bar.querySelectorAll('input')
 ring.className='gs-brush'
 ring.style.cssText='position:absolute;pointer-events:none;border:1px solid white;box-shadow:0 0 0 1px #1469a6;border-radius:50%;transform:translate(-50%,-50%)'
 bar.hidden=ring.hidden=true
 host.append(ring,bar)
 let stroke,frame
 function cancel(){
  cancelAnimationFrame(frame)
  if(stroke?.changed&&api.read().mesh===stroke.mesh)stroke.view.set(api.read().mesh,true)
  stroke=null
 }
 window.addEventListener('gfem:geometry',()=>{
  cancel()
  bar.hidden=api.tool()!=='sculpt'
  if(hint)hint.hidden=!bar.hidden
  canvas.style.cursor=bar.hidden?'':'crosshair'
  ring.hidden=true
  if(bar.hidden)return
  const {scene}=api.read(),obj=scene.objects[scene.active]
  bar.lastElementChild.textContent=obj.recipe.kind!=='mesh'||obj.modifiers?.length?
   'First stroke bakes the active shape into a mesh and clears its modifier stack. Undo restores both.':
   'Drag to sculpt · Shift + drag to pan · Esc to cancel'
 })
 function cursor(e){
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
  ring.hidden=e.shiftKey||!radius.value||!radius.checkValidity()
  ring.style.left=x+'px';ring.style.top=y+'px'
  ring.style.width=ring.style.height=2*Number(radius.value)+'px'
  return [x,y]
 }
 canvas.addEventListener('pointerleave',()=>{ring.hidden=true})
 canvas.addEventListener('pointerdown',e=>{
  if(bar.hidden||e.button||e.shiftKey)return
  e.preventDefault()
  e.stopImmediatePropagation()
  if(stroke)return
  try{
   api.guard()
   if(!radius.reportValidity()||!strength.reportValidity())return
   const {scene,mesh,view,version}=api.read(),range=mesh.ranges[scene.active]
   if(!range?.faceCount)throw Error('Select a visible surface to sculpt.')
   const neighbors=new Map()
   if(brush.value==='Smooth'){
    for(const face of mesh.triangles.slice(range.faceStart,range.faceStart+range.faceCount))
     for(const i of face){
      if(!neighbors.has(i))neighbors.set(i,new Set())
      for(const j of face)if(i!==j)neighbors.get(i).add(j)
     }
   }
   canvas.setPointerCapture(e.pointerId)
   const preview={...mesh,gradients:[],vertices:mesh.vertices.slice()}
   stroke={id:e.pointerId,solo:api.read().solo,scene,mesh,preview,view,range,version,neighbors,brush:brush.value,
    radius:Number(radius.value),strength:Number(strength.value)/100,last:cursor(e)}
   dab(stroke,...stroke.last)
  }catch(err){cancel();api.status(err.message,true)}
 },true)
 function move(){
  if(!stroke?.point)return
  const [x,y]=stroke.point,[a,b]=stroke.last
  const steps=Math.min(8,Math.floor(Math.hypot(x-a,y-b)/Math.max(1,stroke.radius*.15)))
  if(!steps)return
  stroke.last=stroke.point
  for(let i=1;i<=steps;i++)dab(stroke,a+(x-a)*i/steps,b+(y-b)*i/steps)
  if(stroke.changed)stroke.view.set(stroke.preview,true)
 }
 canvas.addEventListener('pointermove',e=>{
  if(bar.hidden)return
  const point=cursor(e)
  if(stroke?.id!==e.pointerId)return
  stroke.point=point
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(move)
 })
 canvas.addEventListener('pointerup',e=>{
  if(stroke?.id!==e.pointerId)return
  try{
   cancelAnimationFrame(frame)
   stroke.point=cursor(e)
   move()
   const {scene,preview,range,changed,version}=stroke
   api.guard()
   if(api.read().version!==version)return cancel()
   if(!changed){
    cancel()
    return api.status('Brush over vertices on the active surface. Increase the radius or subdivide coarse geometry.')
   }
   const next=structuredClone(scene),index=scene.active,obj=next.objects[index]
   const {start,count,faceStart,faceCount}=range
   const vertices=preview.vertices.slice(start,start+count).map(p=>GFEMScene.toLocal(scene,index,p))
   const triangles=preview.triangles.slice(faceStart,faceStart+faceCount).map(t=>t.map(i=>i-start))
   obj.recipe={kind:'mesh',name:obj.recipe.name||'Sculpt',vertices,triangles}
   obj.modifiers=[]
   api.commit(next)
   stroke=null
  }catch(err){cancel();api.status(err.message,true)}
 })
 for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
  if(stroke?.id===e.pointerId)cancel()
 })
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&stroke)cancel()})
}
})()
