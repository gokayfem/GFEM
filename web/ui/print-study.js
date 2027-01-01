;(()=>{
'use strict'
let inspector
function create(root){
 const inputs={}
 let tensors,axis,layers,layer
 function add(tag,text=''){
  const el=document.createElement(tag)
  el.textContent=text
  root.append(el)
  return el
 }
 function field(key,title,value,onEdit){
  const row=add('label'),label=document.createElement('span')
  const input=document.createElement('input')
  label.textContent=title
  Object.assign(input,{type:'number',required:true,step:'any',value})
  input.addEventListener('input',onEdit)
  row.append(label,input)
  inputs[key]=input
 }
 const read=key=>inputs[key].valueAsNumber
 const fmt=x=>Number(x.toPrecision(4)).toString()
 add('h3','Interlayer strength')
 add('small','Illustrative limits. Use measured layer bond strengths for your print process.')
 field('normal','Tension · MPa',20,strength)
 field('shear','Shear · MPa',12,strength)
 const result=add('small'),ranking=add('small')
 result.setAttribute('role','status')
 function strength(){
  ranking.textContent=''
  if(!tensors?.length){
   result.textContent='Solve a load case in Static Structural, then load that source to compare layer stresses.'
   return
  }
  try{
   const limits={normal:read('normal'),shear:read('shear')}
   const {ratio,tension,shear}=PrintStrength.check(tensors,axis,limits)
   const ranked=PrintStrength.rank(tensors,limits)
   result.textContent=axis+' peak utilization '+fmt(100*ratio)+'% (limit 100%). At that sample, opening is '+
    fmt(tension)+' MPa and shear is '+fmt(shear)+' MPa.'
   ranking.textContent='Lowest utilization first · '+ranked.map(r=>'±'+r.up[1]+' '+fmt(100*r.ratio)+'%').join(' · ')+
    '. Uses fixed Static Structural stresses. Changing orientation does not recompute stiffness or loads.'
  }catch(error){result.textContent=error.message}
 }
 add('h3','Layer cooling')
 const geometry=add('small')
 add('small','Illustrative inputs, independent of filament selection. Set the span for contraction and bow.')
 function clear(){thermal.textContent=''}
 field('seconds','Time · s/layer',10,clear)
 field('nozzle','Nozzle · °C',210,clear)
 field('bed','Bed · °C',60,clear)
 field('air','Air · °C',25,clear)
 field('diffusivity','Diffusivity · mm²/s',0.1,clear)
 field('alpha','Expansion · µm/m/K',70,clear)
 field('length','Span · mm',100,clear)
 const button=add('button','Run thermal screen'),thermal=add('small')
 button.type='button'
 thermal.setAttribute('role','status')
 button.addEventListener('click',()=>{
  try{
   const {bottom,top,contraction,bow,warning}=PrintDeposition.run({
    layers,layer,seconds:read('seconds'),nozzle:read('nozzle'),bed:read('bed'),
    air:read('air'),diffusivity:read('diffusivity'),alpha:read('alpha'),length:read('length')
   })
   thermal.textContent='Bottom '+fmt(bottom)+' °C · Top '+fmt(top)+' °C · Free contraction '+
    fmt(contraction)+' mm · Bow '+fmt(bow)+' mm. '+warning
  }catch(error){thermal.textContent=error.message}
 })
 return ({source,pose,up,options})=>{
  tensors=source?.tensors
  axis=up
  strength()
  if(layers!==pose?.layers||layer!==options?.layer)clear()
  layers=pose?.layers
  layer=options?.layer
  button.disabled=!(layers>0&&layer>0)
  geometry.textContent=button.disabled?'Load a part with a positive build height.':
   layers+' layers × '+fmt(layer)+' mm · Modeled height '+fmt(layers*layer)+' mm'
 }
}
globalThis.printStudy=state=>{
 if(!inspector)inspector=create(document.getElementById('prStudy'))
 inspector(state)
}
})()
