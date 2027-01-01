;(()=>{
'use strict'

const defaults={
 mirror:{axis:'X',offset:0},array:{count:2,offset:[10,0,0]},
 smooth:{iterations:1,strength:.5},subdivision:{iterations:1},
 solidify:{thickness:1},decimate:{ratio:.5},bevel:{width:1},remesh:{resolution:24}
}
const axes=['X','Y','Z']
const title=s=>s[0].toUpperCase()+s.slice(1)
const editing=new WeakSet()

function add(parent,tag,text='',cls=''){
 const el=document.createElement(tag)
 el.className=cls
 el.textContent=text
 parent.append(el)
 return el
}

globalThis.renderStudioModifiers=function(host,api){
 // A synchronous field commit already has its new value in the DOM. Retain
 // the controls so Tab and clicks can reach the next field without interruption.
 if(editing.has(host))return
 const {scene,mesh,locked}=api.read()
 const object=scene.objects[scene.active],mods=object.modifiers||[]
 const scroll=host.closest('.gg-scroll')||host,top=scroll.scrollTop
 const selected=host.querySelector('.gs-mod-add select')?.value||'mirror'
 host.replaceChildren()

 function change(update,field=false){
  try{
   api.guard()
   const next=structuredClone(api.read().scene)
   update(next.objects[next.active].modifiers??=[])
   if(field)editing.add(host)
   api.commit(next,field)
  }catch(error){
   editing.delete(host)
   renderStudioModifiers(host,api)
   api.status(error.message,true)
  }finally{editing.delete(host)}
 }
 function button(parent,text,description,action,blocked=false){
  const b=add(parent,'button',text)
  b.type='button'
  b.title=description
  b.setAttribute('aria-label',description)
  b.disabled=locked||blocked
  b.onclick=()=>change(action)
 }
 function select(parent,description,options,value){
  const el=add(parent,'select')
  el.setAttribute('aria-label',description)
  for(const key of options)add(el,'option',title(key)).value=key
  el.value=value
  el.disabled=locked
  return el
 }

 add(host,'strong',object.recipe.name||title(object.recipe.kind))
 if(mesh.lines){
  add(host,'p','Sweep the path into a surface before adding modifiers.')
  return
 }
 const row=add(host,'div','','gs-mod-add')
 const picker=select(row,'Modifier type',Object.keys(defaults),selected)
 button(row,'+ Add','Add modifier',list=>{
  const type=picker.value,mod={type,...structuredClone(defaults[type])}
  // Start copies just beyond the object, even when centered at the origin.
  const {mesh,scene}=api.read()
  const range=mesh.ranges?.[scene.active]
  if(range&&(type==='mirror'||type==='array')){
   let low=Infinity,high=-Infinity
   for(let j=range.start;j<range.start+range.count;j++){
    const [x]=GFEMScene.toLocal(scene,scene.active,mesh.vertices[j])
    low=Math.min(low,x)
    high=Math.max(high,x)
   }
   const span=high-low||10
   if(type==='mirror')mod.offset=Number((high+span*.05).toPrecision(6))
   else mod.offset[0]=Number((span*1.1).toPrecision(6))
  }
  list.push(mod)
 },mods.length>=16)
 if(!mods.length)add(host,'small','Modifiers apply in order to the selected object.')
 if(mods.length>=16)add(host,'small','Limit of 16 modifiers reached.')

 mods.forEach((mod,i)=>{
  const {type}=mod,known=Object.hasOwn(defaults,type)
  const name=known?title(type):'Unknown modifier'
  const card=add(host,'div','','gs-mod')
  const head=add(card,'div','','gs-mod-head')
  const label=add(head,'label')
  const check=add(label,'input')
  check.type='checkbox'
  check.checked=mod.enabled!==false
  check.disabled=locked||!known
  check.onchange=()=>change(list=>list[i].enabled=check.checked,true)
  label.append(name)
  function move(j){return list=>list.splice(j,0,list.splice(i,1)[0])}
  button(head,'↑','Move '+name+' up',move(i-1),i===0)
  button(head,'↓','Move '+name+' down',move(i+1),i===mods.length-1)
  button(head,'×','Remove '+name,list=>list.splice(i,1))
  if(!known)return

  function number(parent,key,text,min,max,axis){
   const input=add(add(parent,'label',text),'input')
   input.type='number'
   input.disabled=locked
   input.required=true
   input.step=['count','iterations','resolution'].includes(key)?1:'any'
   if(min!=null)input.min=min
   if(max!=null)input.max=max
   const value=mod[key]??defaults[type][key]
   input.value=axis==null?value:value[axis]
   input.onchange=()=>{
    if(!input.checkValidity()){
     api.status(input.validationMessage,true)
     input.value=input.defaultValue
     return
    }
    change(list=>{
     if(axis==null)list[i][key]=input.valueAsNumber
     else list[i][key][axis]=input.valueAsNumber
    },true)
    input.defaultValue=input.value
   }
   input.defaultValue=input.value
  }
  switch(type){
   case 'mirror':{
    const axis=select(add(card,'label','Axis'),'Mirror axis',axes,mod.axis??'X')
    axis.onchange=()=>change(list=>list[i].axis=axis.value,true)
    number(card,'offset','Plane offset (mm)')
    break
   }
   case 'array':{
    number(card,'count','Count',1,120000)
    add(card,'span','Offset (mm)')
    const vector=add(card,'div','','gs-mod-vector')
    axes.forEach((axis,j)=>number(vector,'offset',axis,null,null,j))
    break
   }
   case 'smooth':
    number(card,'iterations','Iterations',0,100)
    number(card,'strength','Strength',0,1)
    break
   case 'subdivision':number(card,'iterations','Iterations',1,4);break
   case 'solidify':number(card,'thickness','Thickness (mm)');break
   case 'decimate':number(card,'ratio','Ratio',0,1);break
   case 'bevel':number(card,'width','Width (mm)',0);break
   case 'remesh':number(card,'resolution','Resolution',8,48);break
  }
 })
 scroll.scrollTop=top
}
})()
