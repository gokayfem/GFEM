// Independent orthographic snapshot of the input mesh. No solver or WebGL context.
;(()=>{
'use strict'
function snapshot(project,id){
 const {model,part}=GFEMProject.resolve(project,id)
 const {X,bounds}=ElementLibrary.topology(model)
 const min=[Infinity,Infinity,Infinity],max=min.map(v=>-v)
 for(const p of X)for(let k=0;k<3;k++){
  min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k])
 }
 const center=min.map((v,k)=>(v+max[k])/2)
 const nodes=X.map(p=>p.map((v,k)=>v-center[k]))
 const marked=new Map()
 for(const [kind,items] of [['Support',model.supports],['Load',model.loads]])
  for(const item of items)for(const face of model.groups?.[item.group]||[])
   marked.set(FacetSelection.key(face),kind)
 const faces=Array.from(bounds.values(),({inds,nc})=>({
  indices:inds.slice(0,nc),kind:marked.get(FacetSelection.key(inds))
 }))
 return {nodes,faces,name:part.name,count:model.elements.length}
}
const colors={Load:'#dc731b',Support:'#00877c'}
function render(ctx,{nodes,faces},yaw,pitch){
 const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(pitch),v=Math.sin(pitch)
 const points=nodes.map(([x,y,z])=>[c*x-s*y,-v*(s*x+c*y)-u*z,v*z-u*(s*x+c*y)])
 const {width:w,height:h}=ctx.canvas
 let scale=Infinity
 for(const [x,y] of points)scale=Math.min(scale,w/Math.abs(x),h/Math.abs(y))
 if(!Number.isFinite(scale))return
 const ordered=faces.map(({indices,kind})=>{
  const pts=indices.map(i=>points[i])
  return {pts,kind,z:pts.reduce((sum,p)=>sum+p[2],0)/pts.length}
 }).sort((a,b)=>a.z-b.z)
 ctx.clearRect(0,0,w,h)
 ctx.lineJoin='round'
 for(const {pts,kind} of ordered){
  const [a,b,d]=pts
  ctx.beginPath()
  for(const [x,y] of pts)ctx.lineTo(w/2+x*scale*.43,h/2+y*scale*.43)
  ctx.closePath()
  if(d){
   const [x,y,z]=b.map((n,i)=>n-a[i]),[l,m,n]=d.map((n,i)=>n-a[i])
   const nx=y*n-z*m,ny=z*l-x*n,nz=x*m-y*l
   // Screen Y points down. Outward faces away from the viewer have positive area.
   if(nz>=0)continue
   const light=Math.abs(.25*nx+.65*ny+.71*nz)/(Math.hypot(nx,ny,nz)||1)
   ctx.fillStyle=colors[kind]||'hsl(205 60% '+(48+34*light)+'%)'
   ctx.fill()
  }
  ctx.strokeStyle=d?'#174b70':colors[kind]||'#174b70'
  ctx.lineWidth=d?1.2:4
  ctx.stroke()
 }
}
globalThis.GFEMAgentPreview=function(parent,project,id,label){
 const mesh=snapshot(project,id)
 const fig=document.createElement('figure')
 fig.className='agent-model'
 const caption=document.createElement('figcaption'),views=document.createElement('div')
 caption.append(label,views)
 const canvas=document.createElement('canvas')
 canvas.width=720;canvas.height=400;canvas.tabIndex=0
 canvas.setAttribute('aria-label',mesh.name+' mesh. Drag or use arrow keys to rotate.')
 canvas.title='Drag or use arrow keys to rotate'
 const ctx=canvas.getContext('2d')
 const key=document.createElement('div')
 key.className='agent-key'
 key.append(mesh.count.toLocaleString()+' elements')
 for(const [kind,color] of Object.entries(colors)){
  if(!mesh.faces.some(f=>f.kind===kind))continue
  const tag=document.createElement('span')
  tag.textContent=kind
  tag.style.setProperty('--swatch',color)
  key.append(tag)
 }
 let yaw=Math.PI/4,pitch=Math.asin(1/Math.sqrt(3)),drag=null
 function draw(){render(ctx,mesh,yaw,pitch)}
 for(const [name,x,y] of [['Iso',yaw,pitch],['Top',0,Math.PI/2],['Front',0,0]]){
  const button=document.createElement('button')
  button.type='button';button.textContent=name
  button.onclick=()=>{yaw=x;pitch=y;draw()}
  views.append(button)
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return
  canvas.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,yaw,pitch}
 }
 canvas.onpointermove=e=>{
  if(!drag||!canvas.hasPointerCapture(e.pointerId))return
  yaw=drag.yaw+(e.clientX-drag.x)*.012
  pitch=drag.pitch+(e.clientY-drag.y)*.012
  draw()
 }
 canvas.onlostpointercapture=()=>{drag=null}
 canvas.onkeydown=e=>{
  const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key]
  if(!step)return
  e.preventDefault()
  yaw+=step[0]*.15;pitch+=step[1]*.15;draw()
 }
 draw()
 fig.append(caption,canvas,key)
 parent.append(fig)
}
})()
