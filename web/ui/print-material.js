;(()=>{
'use strict'
// take() returns a detached model and rejects uncommitted editor changes.
function printedModel(orthotropic){
 const model=projectEditor.take()
 if(model.steps?.restart||model.transient?.restart)throw Error('Remove the restart state before changing stiffness.')
 const name=model.elements[0]?.material
 const named=name==null?null:model.materials?.[name]
 if(name!=null&&!named)throw Error('Unknown Elements material.')
 const base=(model.props??={})
 const shared={...base,...named}
 for(const e of model.elements){
  if(e.material!==name||['E','nu','rho','orthotropic','catalog'].some(k=>e.props?.[k]!=null))
   throw Error('Use one material assignment without per-element material overrides.')
  const p={...shared,...e.props}
  if(ElementLibrary.types[e.type]?.dim!==3||e.type==='Hex8I'||p.bbar||p.mixed)
   throw Error('Use standard 3D solids without mean strain, incompatible modes or mixed pressure.')
  if(p.layers||p.plastic||p.hyperelastic||p.interface||p.viscosity||p.section)
   throw Error('Use a linear elastic solid without layers, interfaces or viscosity.')
 }
 // Remove inherited stiffness and stale catalog provenance, retaining density.
 for(const props of named?[base,named]:[base]){
  for(const key of ['E','nu','orthotropic','catalog'])delete props[key]
 }
 const target=named??base
 target.orthotropic=orthotropic
 if(named){
  let label='Printed solid'
  while(Object.hasOwn(model.materials,label))label+='*'
  model.materials[label]=named
  delete model.materials[name]
  for(const e of model.elements)e.material=label
 }
 model.name=(model.name||'Elements')+' · Printed solid'
 model.notes='Printed stiffness applied to a copy. Verify density, loads and supports for the new material.'
 ElementLibrary.topology(model)
 validateElementModel.history(model)
 return model
}
function create(parent){
 const root=document.createElement('section')
 parent.append(root)
 const inputs={}
 let up
 function add(tag,text=''){
  const el=document.createElement(tag)
  el.textContent=text
  root.append(el)
  return el
 }
 function field(key,title,value){
  const label=add('label'),span=document.createElement('span'),input=document.createElement('input')
  span.textContent=title
  Object.assign(input,{type:'number',required:true,step:'any',value})
  input.addEventListener('input',refresh)
  label.append(span,input)
  inputs[key]=input
 }
 add('h3','Printed solid stiffness')
 add('small','Illustrative values assume uniform layers and isotropic in-plane stiffness. Use measured properties for your process and infill.')
 field('plane','In-plane E · MPa',2500)
 field('normal','Build E · MPa',1500)
 field('nu','In-plane ν',0.32)
 field('nuThrough','Through-layer ν',0.25)
 field('shear','Through-layer G · MPa',650)
 add('small','Through-layer ν measures contraction along the build axis under in-plane tension.')
 const status=add('small')
 status.setAttribute('role','status')
 function card(){
  const values=Object.fromEntries(Object.entries(inputs).map(([k,input])=>[k,input.valueAsNumber]))
  return PrintOrthotropic.card({...values,up})
 }
 function button(title,filename,data){
  const el=add('button',title)
  el.type='button'
  el.addEventListener('click',()=>{
   try{
    downloadText(filename,JSON.stringify(data(card()),null,2))
    result.textContent='Exported '+filename
   }catch(error){result.textContent=error.message}
  })
  return el
 }
 const material=button('Download material JSON','printed-material.json',orthotropic=>({orthotropic}))
 add('small','The model download applies this global build axis to the current Elements solid, independently of the print preview. Density is unchanged. Open the copy in Elements to solve again.')
 const model=button('Download Elements copy','printed-elements.json',printedModel)
 const result=add('small')
 result.setAttribute('role','status')
 function refresh(){
  result.textContent=''
  try{
   const values=card()
   const inPlaneG=values[{X:7,Y:8,Z:6}[up[1]]]
   status.textContent='Build '+up+' · In-plane G '+Number(inPlaneG.toPrecision(5))+' MPa'
   material.disabled=model.disabled=false
  }catch(error){
   status.textContent=error.message
   material.disabled=model.disabled=true
  }
 }
 return state=>{up=state.up;refresh()}
}
let inspector
globalThis.printMaterial=state=>{
 if(!inspector)inspector=create(document.getElementById('prStudy'))
 inspector(state)
}
})()
