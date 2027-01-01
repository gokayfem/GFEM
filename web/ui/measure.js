// Units belong to the view and draft controls. No unit changes write
// to a study snapshot or a solver result.
;(()=>{
const Q=GFEMQuantity
const base=k=>Q.families[k].units[0]
const us={length:'in',area:'in²',volume:'in³',mass:'lb',density:'lb/in³',
 stress:'psi',force:'lbf',energy:'lbf·in',moment:'lbf·in',speed:'in/s',
 stiffness:'lbf/in',acceleration:'in/s²',temperature:'°F',deltaTemperature:'°F'}
const presets={base:{},kn:{force:'kN',moment:'kN·mm',energy:'J',stiffness:'kN/mm'},
 si:{length:'m',area:'m²',volume:'m³',mass:'kg',density:'kg/m³',stress:'Pa',
 moment:'N·m',energy:'J',speed:'m/s',acceleration:'m/s²',stiffness:'N/m',temperature:'K'},
 us,kip:{...us,force:'kip',stress:'ksi',moment:'kip·in',energy:'kip·in',stiffness:'kip/in'}}
let display=presets.base
const unit=k=>display[k]||base(k)
const convert=(v,k)=>k in display?Q.convert(v,k,base(k),display[k]):v
const nativeUnits={'mm':'length',N:'force',MPa:'stress','mm/s':'speed','mm²':'area','mm³':'volume',
 't/mm³':'density','mm/s²':'acceleration','°C':'temperature','N/mm':'stiffness'}
function dimension(label){
 const i=label.lastIndexOf(' · ')
 if(i<0)return
 const u=label.slice(i+3)
 if(u==='N·mm')return /moment|torque|\bM[xyz]\b/i.test(label)?'moment':'energy'
 if(u==='K'&&/excursion|difference|rise|drop|range|jump/i.test(label))return 'deltaTemperature'
 return Object.hasOwn(nativeUnits,u)?nativeUnits[u]:null
}
function title(name,kind=dimension(name)){
 return kind?name.slice(0,name.lastIndexOf(' · ')+3)+unit(kind):name
}
function set(name){
 if(!Object.hasOwn(presets,name))throw Error('Unknown Project unit preset.')
 display=presets[name]
}
// Preserve the unrounded quantity behind a formatted control. A unit
// switch validates all drafts before changing any text. Only an actual
// edit parses a new number into canonical units.
const draft=new WeakMap()
const format=x=>String(+x.toPrecision(12))
function read(field){
 const d=draft.get(field)
 if(!d)return field.valueAsNumber
 if(field.value===d.text)return d.value
 if(!field.value.trim())return null
 return Q.parse(field.value,d.kind,d.unit,base(d.kind))
}
function group(parent,kind,caption,onChange){
 const src=base(kind)
 let current=unit(kind)
 const label=document.createElement('label'),s=document.createElement('span'),select=document.createElement('select')
 label.className='pjrow measureUnit';s.textContent=caption
 for(const u of Q.families[kind].units)select.add(new Option(u,u))
 select.value=current;select.setAttribute('aria-label',caption);label.append(s,select);parent.append(label)
 const controls=[]
 function show(field){
  const d=draft.get(field)
  field.removeAttribute('aria-invalid')
  d.note.classList.remove('measureBad')
  try{
   const v=read(field)
   d.note.textContent=v!=null&&(current!==src||Q.read(field.value,kind,current).explicit)?
     '= '+format(v)+' '+src:''
  }catch(e){
   d.note.textContent=e.message
   d.note.classList.add('measureBad')
   field.setAttribute('aria-invalid','true')
  }
 }
 const textFor=(x,u)=>x==null?'':u===src?String(x):format(Q.convert(x,kind,src,u))
 function paint(field,value,text){
  const d=draft.get(field)
  Object.assign(d,{value,unit:current,text})
  field.value=text
  const heading=d.caption.replace(' · '+src,' · '+current)
  field.parentElement.firstChild.textContent=heading
  field.setAttribute('aria-label',heading)
  show(field)
 }
 select.onchange=()=>{
  const next=select.value,pending=[]
  for(const field of controls){
   try{const v=read(field);pending.push([field,v,textFor(v,next)])}
   catch(e){
    select.value=current;show(field);field.focus()
    const note=draft.get(field).note
    note.textContent=e.message;note.classList.add('measureBad')
    return
   }
  }
  current=next
  for(const record of pending)paint(...record)
  onChange?.()
 }
 return {get unit(){return current},attach(field){
  const value=field.value===''?null:Number(field.value)
  field.type='text';field.autocomplete='off';field.spellcheck=false;field.classList.add('measureValue')
  const note=document.createElement('small')
  note.className='measureValueNote';field.after(note)
  draft.set(field,{kind,caption:field.parentElement.firstChild.textContent,note})
  paint(field,value,textFor(value,current))
  controls.push(field)
  field.addEventListener('input',()=>show(field))
 }}
}
globalThis.GFEMMeasure={base,unit,convert,set,dimension,title,group,read,format}
})()
