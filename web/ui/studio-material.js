;(()=>{
'use strict'
const presets=[
 ['Studio','#398db5',.1,.38],['Steel','#abb8c6',1,.28],['Copper','#dd8657',1,.23],
 ['Brass','#dbb263',.95,.27],['Chrome','#d7dee6',1,.08],['Graphite','#485160',.7,.52],
 ['Ceramic','#eeeae3',0,.19],['Enamel','#ce4038',.05,.16],['Rubber','#34383d',0,.88]
]
function el(tag,cls='',text=''){
 const node=document.createElement(tag)
 node.className=cls
 node.textContent=text
 return node
}
function shade(ball,{color,metallic,roughness}){
 ball.style.backgroundColor=color
 ball.style.setProperty('--gs-reflection',metallic)
 ball.style.setProperty('--gs-shine',1-.88*roughness)
 ball.style.setProperty('--gs-blur',(11+roughness*50)+'%')
}
function panel(host,api){
 const root=el('div','gs-material'),heading=el('strong'),ball=el('span','gs-sphere')
 const top=el('div','gs-material-top'),grid=el('div','gs-material-grid')
 top.append(ball,heading)
 root.append(top,el('div','gs-material-note','Visual only. These settings don’t change simulation properties.'),grid)
 const fields={},samples=[]
 function preview(){
  const current={color:fields.color.value,metallic:+fields.metallic.value,roughness:+fields.roughness.value}
  shade(ball,current)
  for(const [button,m] of samples){
   button.setAttribute('aria-pressed',String(Object.keys(current).every(k=>current[k]===m[k])))
  }
 }
 function apply(patch){
  try{
   api.guard()
   const scene=structuredClone(api.read().scene),obj=scene.objects[scene.active??0]
   obj.material={...obj.material,...patch}
   api.commit(scene)
  }catch(error){api.status(error.message,true)}
  refresh()
 }
 for(const [name,color,metallic,roughness] of presets){
  const material={color,metallic,roughness},button=el('button'),sample=el('span','gs-sphere')
  shade(sample,material)
  button.type='button'
  button.append(sample,name)
  button.onclick=()=>apply(material)
  grid.append(button)
  samples.push([button,material])
 }
 const updates=[]
 for(const [key,title] of [['color','Base color'],['roughness','Roughness'],['metallic','Metallic']]){
  const row=el('label','gs-material-row',title),input=el('input'),value=el('span')
  fields[key]=input
  input.type=key==='color'?'color':'range'
  if(key!=='color')Object.assign(input,{min:'0',max:'1',step:'0.01'})
  const read=()=>key==='color'?input.value:+input.value
  const display=()=>{value.textContent=key==='color'?read().toUpperCase():read().toFixed(2)}
  input.oninput=()=>{display();preview()}
  input.onchange=()=>apply({[key]:read()})
  updates.push(m=>{input.value=m[key];display()})
  row.append(input,value)
  root.append(row)
 }
 root.append(el('div','gs-material-note','Use Material or Rendered view to see the finish.'))
 host.replaceChildren(root)
 function refresh(){
  const {scene,locked}=api.read(),obj=scene.objects[scene.active??0]
  heading.textContent=obj.recipe.name||obj.recipe.kind
  const m={color:'#398db5',roughness:.38,metallic:.1,...obj.material}
  updates.forEach(update=>update(m))
  preview()
  root.inert=locked
 }
 return refresh
}
const panels=new WeakMap()
globalThis.renderStudioMaterial=(host,api)=>{
 if(!panels.has(host)||!host.firstChild)panels.set(host,panel(host,api))
 panels.get(host)()
}
})()
