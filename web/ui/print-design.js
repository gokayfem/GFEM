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
 picker.add(new Option('Lattice plate','lattice'))
 label.append(picker)
 add('small','Generating a part replaces the Print preview. Check strength and printability separately.')
 const start=root.children.length
 add('small','A 10 × 5 × 5 grid is clamped at one end and loaded downward at the other. The density threshold sets the final shape, so its volume can differ from the target.')
 const fraction=number('Target fraction',.45,.15,1)
 const iterations=number('Iterations',12,1,40,1)
 const threshold=number('Density threshold',.3,0,1)
 const cell=number('Cell size · mm',6,.01,100)
 method('topology',{fraction,iterations,threshold,cell})

 const middle=root.children.length
 add('small','An 8 × 4 array of square holes in a 3 mm plate. Stress weighting shrinks holes in columns with higher peak von Mises stress.')
 const pitch=number('Pitch · mm',8,4,16)
 const wall=number('Minimum wall · mm',1,.5,2)
 const weighted=field('Use source stress',{type:'checkbox'})
 const note=add('small')
 method('lattice',{pitch,wall},()=>({stress:weighted.checked?peaks:null}))
 const controls=Array.from(root.children).slice(start)
 picker.onchange=()=>controls.forEach((control,i)=>{
  control.hidden=(i+start<middle)!==(picker.value==='topology')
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
