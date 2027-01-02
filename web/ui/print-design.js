;(()=>{
'use strict'
let inspector

// Map the source's full X extent to the eight columns of the example plate.
function columnPeaks(source){
 if(!source?.stress?.length||source.stress.length!==source.faces.length)return null
 const {vertices,faces,stress}=source
 let lo=Infinity,hi=-Infinity
 for(const [x] of vertices){
  lo=Math.min(lo,x)
  hi=Math.max(hi,x)
 }
 if(!(hi>lo))return null
 const peaks=Array(8).fill(0)
 for(let i=0;i<faces.length;i++){
  if(!Number.isFinite(stress[i]))return null
  const [a,b,c]=faces[i]
  const x=(vertices[a][0]+vertices[b][0]+vertices[c][0])/3
  const bin=Math.max(0,Math.min(7,Math.floor(8*(x-lo)/(hi-lo))))
  peaks[bin]=Math.max(peaks[bin],Math.abs(stress[i]))
 }
 return peaks.some(v=>v>0)?peaks:null
}

// Keep a single editable brief for the UI, Node tool and exported design.
// All iteration frames are from the solver, before the ribs are fitted.
function webControls(add,number,run){
 const examples=WebDesign.examples(),tabs=add('div')
 tabs.className='prWebTabs'
 for(const [name,spec] of Object.entries(examples)){
  const b=document.createElement('button')
  b.type='button'
  b.textContent=name
  b.onclick=()=>setBrief(spec,name)
  tabs.append(b)
 }
 const canvas=add('canvas'),caption=add('small'),scrub=document.createElement('input')
 canvas.className='prWebMap'
 canvas.width=620;canvas.height=250
 canvas.setAttribute('aria-label','Design grid in XY')
 add('div').append(scrub)
 scrub.className='prWebSlider'
 Object.assign(scrub,{type:'range',min:0,max:0,value:0,hidden:true})
 scrub.setAttribute('aria-label','Review iteration')
 const fields={
  fraction:number('Free fraction',.34,.05,.95),
  minimum:number('Min. rib width · mm',5,.1,1000),
  radius:number('Joint radius · mm',3,0,250),
  thickness:number('Depth · mm',8,.1,200),
  cell:number('Grid pitch · mm',3,.1,100),
  iterations:number('Updates',26,1,60,1)
 }
 const details=add('details'),summary=document.createElement('summary')
 details.className='prWebBrief'
 summary.textContent='Edit geometry & loads'
 const json=document.createElement('textarea')
 json.setAttribute('aria-label','Web design JSON')
 json.spellcheck=false
 const help=document.createElement('small')
 help.textContent='XY in mm. Define pads, fixed pad names and forces [Fx, Fy, Fz] in N. Use rect [x,y,width,height], circle [x,y,r] or bar [x,y,x2,y2,r]. Voids cut through all material.'
 const save=document.createElement('button')
 save.type='button';save.textContent='Save brief'
 const open=document.createElement('button'),file=document.createElement('input')
 open.type='button';open.textContent='Open brief'
 file.type='file';file.accept='.json';file.hidden=true
 details.append(summary,help,json,open,save,file)
 const error=add('small')
 error.className='prWebError'
 let grid,frames=[]
 function draw(frame){
  const ctx=canvas.getContext('2d'),{width,height}=canvas
  ctx.clearRect(0,0,width,height)
  if(!grid)return
  const {nx,ny,w,h,dx,dy,mask,seats,cases,fixed}=grid
  const scale=Math.min((width-24)/w,(height-24)/h)
  const a=dx*scale,b=dy*scale,x=(width-w*scale)/2,y=(height+h*scale)/2
  const colors=new Map()
  for(const name of fixed)for(const i of seats.get(name))colors.set(i,'#b35813')
  for(const c of cases)for(const name of Object.keys(c.forces))for(const i of seats.get(name))colors.set(i,'#087765')
  for(let i=0;i<mask.length;i++)if(mask[i]){
   const alpha=frame?.density[i]??.17
   ctx.fillStyle=colors.get(i)||(mask[i]===2?'#466689':'rgba(18,67,115,'+alpha+')')
   ctx.fillRect(x+i%nx*a,y-(Math.floor(i/nx)+1)*b,a+.3,b+.3)
  }
  caption.textContent=frame?'Step '+frame.step+' / '+frame.iterations+' · '+Number(frame.compliance.toPrecision(4))+' N·mm before fitting':
   nx+' × '+ny+' × '+grid.layers+' cells · Orange supports · Green loads'
 }
 function reset(){
  frames=[];scrub.hidden=true;grid=null;error.textContent='';caption.textContent='';draw()
 }
 function read(){
  const spec=JSON.parse(json.value)
  grid=WebDesign.prepare(spec)
  return spec
 }
 function setBrief(spec,name){
  const next=WebDesign.prepare(spec)
  reset()
  grid=next
  json.value=JSON.stringify(spec,null,2)
  for(const [k,el] of Object.entries(fields))el.value=spec[k]
  for(const b of tabs.children)b.setAttribute('aria-pressed',b.textContent===name)
  draw()
 }
 function attempt(fn){
  error.textContent=''
  try{return fn()}catch(e){error.textContent=e.message}
 }
 for(const field of Object.values(fields))field.oninput=()=>attempt(()=>{
  reset()
  const spec=JSON.parse(json.value)
  for(const [key,el] of Object.entries(fields))spec[key]=el.valueAsNumber
  json.value=JSON.stringify(spec,null,2)
  read()
  draw()
 })
 json.oninput=()=>attempt(()=>{
  reset()
  const spec=read()
  for(const [k,el] of Object.entries(fields))el.value=spec[k]
  for(const b of tabs.children)b.setAttribute('aria-pressed','false')
  draw()
 })
 save.onclick=()=>attempt(()=>{
  read()
  const a=document.createElement('a')
  a.download='web-design.json'
  a.href=URL.createObjectURL(new Blob([json.value],{type:'application/json'}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 })
 open.onclick=()=>file.click()
 file.onchange=async()=>{
  const f=file.files[0];file.value=''
  if(!f)return
  if(f.size>131072){error.textContent='Use a brief smaller than 128 KiB.';return}
  try{setBrief(JSON.parse(await f.text()))}catch(e){error.textContent=e.message}
 }
 scrub.oninput=()=>draw(frames[+scrub.value])
 setBrief(examples.Bracket,'Bracket')
 return ()=>attempt(()=>{
  const spec=read()
  frames=[]
  scrub.hidden=true
  return run(spec,frame=>{
   frames.push(frame)
   scrub.max=frames.length-1
   scrub.value=scrub.max
   scrub.hidden=false
   draw(frame)
  })
 })
}

function create(root){
 let generate,source=Symbol(),peaks
 function add(tag,text=''){
  const el=document.createElement(tag)
  el.textContent=text
  root.append(el)
  return el
 }
 function field(title,options){
  const row=add('label'),span=document.createElement('span'),input=document.createElement('input')
  span.textContent=title
  Object.assign(input,options)
  row.append(span,input)
  return input
 }
 function number(title,value,min,max,step='any'){
  return field(title,{type:'number',required:true,value,min,max,step})
 }
 const methods=new Map()
 function method(task,fields,extra){
  methods.set(task,()=>{
   const params={}
   for(const [name,input] of Object.entries(fields)){
    if(!input.reportValidity())return
    params[name]=input.valueAsNumber
   }
   if(extra)Object.assign(params,extra())
   return generate(task,params)
  })
 }
 add('h3','Parametric design')
 const label=add('label','Method'),picker=document.createElement('select')
 picker.add(new Option('SIMP cantilever','topology'))
 picker.add(new Option('Optimized web','web'))
 picker.add(new Option('Lattice plate','lattice'))
 label.append(picker)
 add('small','Generating a part replaces the Print preview. Check strength and printability separately.')
 const start=root.children.length
 add('small','The beam is clamped at one end and loaded downward at the other. The extracted volume can differ from the target.')
 const fine=field('Fine grid · 18 × 9 × 9',{type:'checkbox',checked:true})
 add('small','Clear for 10 × 5 × 5. The finer solve takes longer and uses a smaller load pad.')
 const fraction=number('Target fraction',.28,.15,1)
 const iterations=number('Iterations',22,1,40,1)
 const threshold=number('Density threshold',.4,0,1)
 const cell=number('Cell size · mm',60/18,.01,100)
 fine.onchange=()=>{
  const pitch=cell.valueAsNumber*(fine.checked?10/18:18/10)
  if(Number.isFinite(pitch))cell.value=String(Math.max(.01,Math.min(100,+pitch.toPrecision(12))))
 }
 const smooth=field('Smooth density surface',{type:'checkbox',checked:true})
 add('small','Surface interpolation keeps the analysis grid fixed. Turn it off to inspect the thresholded cells.')
 method('topology',{fraction,iterations,threshold,cell},()=>({smooth:smooth.checked,fine:fine.checked}))

 const middle=root.children.length
 add('small','An 8 × 4 array of square holes in a 3 mm plate. Stress weighting shrinks holes in columns with higher peak von Mises stress.')
 const pitch=number('Pitch · mm',8,4,16)
 const wall=number('Minimum wall · mm',1,.5,2)
 const weighted=field('Use source stress',{type:'checkbox'})
 const note=add('small')
 method('lattice',{pitch,wall},()=>({stress:weighted.checked?peaks:null}))
 const webStart=root.children.length
 methods.set('web',webControls(add,number,(spec,progress)=>generate('web',spec,progress)))
 const controls=Array.from(root.children).slice(start)
 picker.onchange=()=>controls.forEach((control,i)=>{
  const task=i+start<middle?'topology':i+start<webStart?'lattice':'web'
  control.hidden=picker.value!==task
 })
 picker.onchange()
 const button=add('button','Generate part')
 button.type='button'
 button.onclick=()=>methods.get(picker.value)()
 return state=>{
  generate=state.generate
  if(source===state.source)return
  source=state.source
  peaks=columnPeaks(source)
  weighted.disabled=!peaks
  weighted.checked=false
  note.textContent=peaks?'Peak stress by source X column (MPa) · '+peaks.map(v=>Number(v.toPrecision(3))).join(' · '):
   'Load a solved part with nonzero surface stresses and X span to enable weighting.'
 }
}

globalThis.printDesign=state=>{
 if(!inspector)inspector=create(document.getElementById('prDesign'))
 inspector(state)
}
})()
