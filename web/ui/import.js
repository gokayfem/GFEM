;(()=>{
'use strict'
const el=id=>document.getElementById('mi'+id)
const canvas=el('View'),ctx=canvas.getContext('2d')
const axes=['x','y','z'],key=q=>q.slice().sort((a,b)=>a-b).join('/')
const bands=['#192cc0','#076aff','#00bef5','#00dcca','#48d33f','#cde52c','#ffd52b','#ff7623','#dd251c']
const fmt=x=>String(+x.toPrecision(5))
let mesh,faces,points,radius,result,cellColors,cellPeaks,advanced=false,yaw,pitch,drag,queued=false
function message(s,error=false){
 el('Status').textContent=s
 el('Status').classList.toggle('error',error)
}
function number(id,optional=false){
 const input=el(id)
 if(optional&&!input.validity.badInput&&input.value==='')return null
 if(!Number.isFinite(input.valueAsNumber))throw Error('Enter a number for '+input.parentNode.textContent.trim()+'.')
 return input.valueAsNumber
}
function simple(){
 const mode=+el('Mode').value
 const mat=[number('E'),number('Nu'),number('Strain'),2.7e-9]
 return {
  hexI:el('Brick').value==='1',
  materials:Object.fromEntries(Array.from(new Set(mesh.regions),r=>[r,mat])),
  supports:[{side:el('Support').value,motion:axes.map(a=>number('U'+a,true))}],
  loads:[{side:el('Load').value,params:[mode,number('Fx'),mode?number('Fy'):0,mode?number('Fz'):0,
   ...axes.map(a=>mode===3?number('D'+a):0)]}]
 }
}
function config(){return advanced?JSON.parse(el('Json').value):simple()}
function display(){
 const field=el('Display').value
 const contour=!!result&&field!=='setup'
 el('Assignments').hidden=contour
 el('Legend').hidden=!contour
 cellColors=cellPeaks=null
 if(contour){
  const stress=field==='vm',unit=stress?'MPa':'mm'
  // Nodal vectors are in input node order. Stress samples are grouped by
  // Hex8 in input cell order, eight Gauss points per cell, as in the VTU.
  const u=stress?null:result.U.map(v=>Math.hypot(...v))
  const peaks=mesh.H.map((nodes,i)=>stress?
   Math.max(...result.vm.slice(8*i,8*i+8)):
   nodes.reduce((peak,n)=>Math.max(peak,u[n]),0))
  cellPeaks=peaks
  const hi=peaks.reduce((peak,v)=>Math.max(peak,v),0)
  const palette=hi?bands:[bands[0]]
  cellColors=peaks.map(v=>hi?bands[Math.min(bands.length-1,Math.floor(bands.length*(v/hi)))]:bands[0])
  el('Source').textContent='Undeformed · cell max of 8 '+(stress?'Gauss points':'nodes')
  el('Hi').textContent=fmt(hi)+' '+unit
  el('Ramp').replaceChildren(...palette.map((color,i)=>{
   const swatch=document.createElement('span')
   swatch.style.background=color
   swatch.title=fmt(hi*(i/palette.length))+' – '+fmt(hi*((i+1)/palette.length))+' '+unit
   return swatch
  }))
 }
 redraw()
}
function changed(){
 result=null
 el('Display').disabled=true
 el('Display').value='setup'
 el('VTU').disabled=el('Native').disabled=el('Summary').hidden=true
 const mode=+el('Mode').value
 el('First').textContent=mode?'X':'Inward pressure'
 el('Fy').parentNode.hidden=el('Fz').parentNode.hidden=!mode
 el('Offset').hidden=mode!==3
 message('Review the selected surfaces and solve to update results.')
 const marks=new Map()
 function mark(name,bit){
  if(typeof name!=='string'||!Object.hasOwn(mesh.surfaces,name))return
  for(const q of mesh.surfaces[name]){
   const k=key(q)
   marks.set(k,(marks.get(k)||0)|bit)
  }
 }
 if(advanced){
  try{
   const c=config()
   for(const s of new Set(c.supports.map(s=>s.side)))mark(s,1)
   for(const s of new Set(c.loads.map(s=>s.side)))mark(s,2)
  }catch{message('Check the JSON syntax and support and load lists.',true)}
 }else{
  mark(el('Support').value,1)
  mark(el('Load').value,2)
 }
 for(const face of faces)face.mark=marks.get(face.key)||0
 display()
}
function editor(useJson){
 try{
  if(useJson&&!advanced)el('Json').value=JSON.stringify(simple(),null,2)
  advanced=useJson
  el('Form').hidden=advanced
  el('Code').hidden=!advanced
  el('Advanced').classList.toggle('active',advanced)
  el('Simple').classList.toggle('active',!advanced)
  changed()
 }catch(e){message(e.message,true)}
}
function load(text,name){
 const m=readMSH(text),groups=Object.keys(m.surfaces)
 if(!groups.length)throw Error('Export at least one Quad4 surface group.')
 // Build the exterior even if only a few faces have physical labels.
 const boundary=new Map()
 for(const [owner,h] of m.H.entries()){
  for(const order of [[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]]){
   const q=order.map(i=>h[i]),k=key(q)
   if(!boundary.delete(k))boundary.set(k,{q,key:k,owner})
  }
 }
 mesh=m
 faces=Array.from(boundary.values())
 const center=axes.map((_,i)=>{
  const a=m.X.map(p=>p[i])
  return Math.min(...a)/2+Math.max(...a)/2
 })
 points=m.X.map(p=>p.map((v,i)=>v-center[i]))
 // Fit a sphere once so orbiting never changes the pivot or units per pixel.
 radius=points.reduce((r,p)=>Math.max(r,Math.hypot(...p)),0)||1
 for(const id of ['Support','Load']){
  const menu=el(id)
  menu.replaceChildren()
  for(const s of groups)menu.add(new Option(s+' ('+m.surfaces[s].length+')',s))
 }
 el('Support').value=groups.includes('Root')?'Root':groups[0]
 el('Load').value=groups.includes('Tip')?'Tip':groups.find(s=>s!==el('Support').value)||groups[0]
 for(const input of el('Form').querySelectorAll('input'))input.value=input.defaultValue
 el('Mode').value='2'
 el('Name').textContent=name
 el('Regions').textContent=Array.from(new Set(m.regions)).join(' · ')
 el('Counts').textContent=m.X.length+' nodes · '+m.H.length+' Hex8 · '+groups.length+' surfaces'
 editor(false)
 reset()
}
function solveMesh(){
 try{
  const c=config()
  if(c.dynamic)throw Error('Use study.js for dynamic histories. This tab is static.')
  const state=runImported(getGFEM(),mesh,c)
  const vec=a=>a.map(fmt).join('  ')
  const rows=[
   ['Max displacement',fmt(state.U.reduce((m,v)=>Math.max(m,Math.hypot(...v)),0))+' mm'],
   ['Max sampled von Mises stress',fmt(state.vm.reduce((m,v)=>Math.max(m,v),0))+' MPa'],
   ['Strain energy',fmt(state.energy)+' N·mm'],
   ['Applied force · XYZ',vec(state.force[0])+' N'],
   ['Reaction force · XYZ',vec(state.reaction[0])+' N'],
   ['Force imbalance',fmt(state.defect[0])+' N'],
   ['Moment imbalance',fmt(state.defect[1])+' N·mm'],
   ...state.applied.map((a,i)=>['Load '+(i+1)+' · area and center XYZ',fmt(a.area)+' mm² · '+vec(a.center)+' mm'])
  ]
  el('Summary').replaceChildren(...rows.map(([label,value])=>{
   const line=document.createElement('div'), key=document.createElement('span'), val=document.createElement('span')
   key.textContent=label;val.textContent=value
   line.append(key,val);return line
  }))
  const warnings=[]
  if(state.shared.length)warnings.push(state.shared.length+' loaded components are restrained and react directly.')
  if(state.maxGrad>.02)warnings.push('Large displacement gradient. Check the small-deformation assumption.')
  if(state.m.material.some(a=>a[1]>.45))warnings.push('Near incompressibility may cause excessive stiffness.')
  message('Solved · free residual '+fmt(state.res)+' N. Check mesh convergence. '+warnings.join(' '))
  result=state
  if(el('Display').disabled)el('Display').value='vm'
  el('Display').disabled=false
  el('VTU').disabled=el('Native').disabled=el('Summary').hidden=false
  display()
 }catch(e){changed();message(e.message,true)}
}
globalThis.GFEMPrintSources.import=()=>{
 if(!mesh)throw Error('Open a mesh in Imported Mesh first.')
 return {name:el('Name').textContent,vertices:mesh.X,faces:faces.map(f=>f.q)}
}
if(globalThis.GFEMSources)GFEMSources.import=()=>{
 if(!mesh)return null
 const stress=el('Display').value==='vm',peak=cellPeaks?.reduce((a,b)=>Math.max(a,b),0)??0
 const value=(_,i)=>cellPeaks?cellPeaks[faces[i].owner]/(peak||1):-1
 const triangles=GFEMSkin(mesh.X,faces.map(f=>f.q),value)
 return {title:'Imported Mesh · '+el('Name').textContent,field:!cellPeaks?'Geometry':stress?'von Mises':'Displacement magnitude',
  unit:!cellPeaks?'':stress?'MPa':'mm',lo:0,hi:peak,factor:0,frames:1,frame:0,closed:true,
  note:cellPeaks?el('Source').textContent:'Undeformed geometry',get:()=>({triangles})}
}
function reset(){yaw=.52;pitch=.38;redraw()}
function redraw(){
 if(queued)return
 queued=true
 requestAnimationFrame(()=>{queued=false;draw()})
}
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h||!mesh)return
 const ratio=Math.min(2,window.devicePixelRatio||1)
 canvas.width=w*ratio;canvas.height=h*ratio
 ctx.scale(ratio,ratio)
 const c=Math.cos(yaw),s=Math.sin(yaw),d=Math.cos(pitch),t=Math.sin(pitch)
 function project([x,y,z]){
  const f=y*c-x*s
  return [x*c+y*s,-f*t-z*d,z*t-f*d]
 }
 const p=points.map(project)
 const scale=.47*Math.min(w,h)/radius
 for(const v of p){
  v[0]=w/2+v[0]*scale
  v[1]=h/2+v[1]*scale
  v[2]*=scale
 }
 for(const face of faces)face.depth=face.q.reduce((a,i)=>a+p[i][2],0)
 faces.sort((a,b)=>a.depth-b.depth)
 const colors=['#b4c5d5','#3162cd','#e7603e','#9955bf']
 function path([a,b,c,d]){
  ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.lineTo(d[0],d[1]);ctx.closePath()
 }
 ctx.lineWidth=.9
 for(const face of faces){
  const q=face.q.map(i=>p[i])
  const [a,b,c,d]=q
  const u=c.map((v,i)=>v-a[i]),v=d.map((x,i)=>x-b[i])
  const z=u[0]*v[1]-u[1]*v[0]
  const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2]
  const light=Math.abs(.3*x+.5*y+.81*z)/(Math.hypot(x,y,z)||1)
  path(q)
  ctx.fillStyle=cellColors?cellColors[face.owner]:colors[face.mark];ctx.fill()
  if(!cellColors){
   ctx.fillStyle='rgba(8,27,43,'+((1-light)*(face.mark ? .25 : .59))+')';ctx.fill()
  }
  ctx.strokeStyle='#153245';ctx.stroke()
 }
 ctx.setLineDash([4,4]);ctx.lineWidth=1.5
 for(const face of faces)if(!cellColors&&face.mark){
  path(face.q.map(i=>p[i]));ctx.strokeStyle=colors[face.mark];ctx.stroke()
 }
 ctx.setLineDash([])
 ctx.font='bold 12px Consolas';ctx.textAlign='center'
 ctx.translate(40,h-40)
 for(let i=0;i<3;i++){
  const [x,y]=project(axes.map((_,j)=>+(i===j)))
  ctx.fillStyle=ctx.strokeStyle=['#c21d26','#087138','#1e57b2'][i]
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(x*22,y*22);ctx.stroke();ctx.fillText('XYZ'[i],x*31,y*31+4)
 }
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}
canvas.onlostpointercapture=()=>{drag=null}
canvas.onpointermove=e=>{
 if(!drag)return
 yaw+=(e.clientX-drag[0])*.012
 pitch+=(e.clientY-drag[1])*.012
 drag=[e.clientX,e.clientY];redraw()
}
canvas.onkeydown=e=>{
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault()
 yaw+=.16*((e.key==='ArrowRight')-(e.key==='ArrowLeft'))
 pitch+=.16*((e.key==='ArrowDown')-(e.key==='ArrowUp'))
 redraw()
}
new ResizeObserver(redraw).observe(canvas)
el('Reset').onclick=reset
el('Display').onchange=display
el('Solve').onclick=solveMesh
el('Advanced').onclick=()=>editor(true)
el('Simple').onclick=()=>editor(false)
el('Form').oninput=el('Json').oninput=changed
el('VTU').onclick=()=>downloadText('mesh.vtu',toVTU(result))
el('Native').onclick=()=>downloadText('mesh.gfem',toNative(null,result))
el('Open').onclick=()=>el('File').click()
el('File').onchange=async e=>{
 const f=e.target.files[0]
 if(!f)return
 e.target.value=''
 try{
  if(f.size>8388608)throw Error('File exceeds 8 MiB.')
  load(await f.text(),f.name)
 }catch(err){message('Could not open '+f.name+'. '+err.message,true)}
}
document.getElementById('import').addEventListener('gfem:open-example',e=>{
 if(e.detail==='download')downloadText('arch.msh',demoMSH)
 else load(demoMSH,'Sample arch')
})
load(demoMSH,'Sample arch')
})()
