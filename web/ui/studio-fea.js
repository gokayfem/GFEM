;(()=>{
'use strict'
function node(parent,tag,text){
 const el=document.createElement(tag)
 if(text)el.textContent=text
 parent.append(el)
 return el
}
globalThis.openStudioFEA=api=>{
 api.guard()
 const {mesh,version}=api.read(),project=GFEMStudioProject,target=project.read()
 const box=document.createElement('dialog')
 box.className='gs-fea'
 box.setAttribute('aria-label','Volume mesh')
 node(box,'h3','Volume mesh · Hex8')
 node(box,'p','Use closed, outward-facing solids. Resolve intersections first. Nested shells can create cavities. Check stepped boundaries, missing thin features and disconnected regions.')
 const controls=node(box,'div')
 const divisions=node(node(controls,'label','Longest side · divisions'),'input')
 Object.assign(divisions,{type:'number',min:4,max:48,step:1,value:12})
 const material=node(node(controls,'label','Isotropic material'),'select')
 const cards=materialRecords.filter(c=>c.origin===Cards.sources.grades&&c.status!=='provisional'&&['Elastic','Thermoelastic'].includes(Cards.kind(c)))
 cards.forEach((c,i)=>material.add(new Option(c.name,i)))
 const props=node(box,'p'),preview=node(box,'div')
 const warning=node(box,'p','Replace “'+target.name+'” ('+target.count+' studies) with one structural study. Undo restores previous inputs. Assign loads and supports in Elements before solving.')
 warning.className='gs-fea-warning'
 const error=node(box,'div')
 error.setAttribute('role','alert')
 const actions=node(box,'div')
 actions.className='gs-fea-actions'
 const cancel=node(actions,'button','Cancel'),build=node(actions,'button','Preview mesh'),apply=node(actions,'button','Replace Project')
 let model
 function invalidate(){
  apply.disabled=true
  preview.replaceChildren()
  error.textContent=''
  model=null
 }
 function check(){
  api.guard()
  if(version!==api.read().version)throw Error('Geometry changed. Reopen Volume mesh.')
 }
 material.onchange=()=>{
  const {E,nu,rho}=cards[material.selectedIndex].props
  props.textContent='E '+E+' MPa · ν '+nu+' · ρ '+Number((rho*1e12).toPrecision(6))+' kg/m³'
 }
 divisions.oninput=invalidate
 build.onclick=()=>{
  invalidate()
  try{
   check()
   model=GFEMVolume.build(mesh,divisions.valueAsNumber)
   project.preview(preview,model)
   apply.disabled=false
  }catch(e){error.textContent=e.message}
 }
 apply.onclick=()=>{
  try{
   check()
   const {name,props:{E,nu,rho}}=cards[material.selectedIndex]
   model.props={E,nu,rho}
   model.notes='Cell-center approximation · '+divisions.value+' divisions · '+name+'. Verify material, stepped boundaries, thin features and connectivity. Assign supports and loads.'
   project.replace(target,model)
   box.close()
  }catch(e){error.textContent=e.message}
 }
 cancel.onclick=()=>box.close()
 box.onclose=()=>box.remove()
 material.onchange()
 build.onclick()
 document.body.append(box)
 box.showModal()
}
})()
