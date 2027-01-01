;(()=>{
'use strict'
const states=new WeakMap()
const key=face=>face.slice().sort((a,b)=>a-b).join(',')
function plane(top,face){
 const {inds}=top.bounds.get(key(face))
 const [o,b,c]=inds.slice(0,3).map(i=>top.X[i])
 const [x,y,z]=b.map((v,j)=>v-o[j]),[u,v,w]=c.map((a,j)=>a-o[j])
 // The boundary table orders corners outward. The allowed side is inward.
 const normal=[v*z-w*y,w*x-u*z,u*y-v*x],length=Math.hypot(...normal)
 return {origin:o,normal:normal.map(a=>length?a/length:0)}
}

// Run the same geometry checks as the solver on a private copy of the
// selected faces. The penalty branch needs no global DOF numbering.
function validate(model,top,obstacle){
 const bounds=new Map(),cells=new Map()
 for(const face of model.groups[obstacle.group]){
  const id=key(face),side=top.bounds.get(id),cell=side.e
  if(!cells.has(cell)){
   const {e}=cell
   const pr={...model.props,...(e.material==null?{}:model.materials?.[e.material]),...e.props}
   cells.set(cell,{...cell,pr,local:{}})
  }
  bounds.set(id,{...side,e:cells.get(cell)})
 }
 const m={groups:model.groups,obstacles:[{...obstacle,penalty:obstacle.penalty??1}]}
 addObstacles({m,X:top.X},bounds,(nc,n)=>{
  const t=ElementLibrary.quadFace(nc,n)
  return t.quad.map(([r,s,z,w])=>[w,t.eval(r,s,z)])
 })
}

globalThis.contactEditor=function({model,top,p,make,cap,label,list,input,props,conditions,changed}){
 if(!top.cells.some(c=>c.t.dim===3))return
 const obstacles=model.obstacles??[],groups=model.groups??{}
 const state=states.get(model)??{index:obstacles.length?0:-1,open:false}
 states.set(model,state)
 const box=make(p,'details')
 const title=make(box,'summary','Rigid obstacles · '+obstacles.length,'ecap')
 title.style.cursor='pointer'
 const body=make(box,'div')
 const note=t=>make(body,'small',t)
 function refresh(index){
  state.index=index
  state.open=true
  conditions();props();changed()
 }
 function render(){
  body.replaceChildren()
  const idx=state.index,old=obstacles[idx],hard=!!model.contact
  if(obstacles.length)list(body,'Obstacle',[...obstacles.map((o,i)=>[i,(i+1)+' · '+o.kind+' · '+o.group]),[-1,'+ New obstacle']],old?idx:-1,
   v=>{state.index=Number(v);render()})
  const used=new Set()
  obstacles.forEach((o,i)=>{
   if(i!==idx)for(const face of groups[o.group]??[])used.add(key(face))
  })
  const choices=Object.keys(groups).filter(name=>{
   const faces=groups[name],seen=new Set()
   return name.trim()&&faces.length&&faces.every(face=>{
    if(!Array.isArray(face))return false
    const id=key(face)
    if(used.has(id)||seen.has(id))return false
    seen.add(id)
    return top.bounds.get(id)?.e.t.dim===3
   })
  })
  function remove(){
   obstacles.splice(idx,1)
   if(!obstacles.length){delete model.obstacles;delete model.contact}
   refresh(obstacles.length?Math.min(idx,obstacles.length-1):-1)
  }
  if(!choices.length){
   note('Choose a named group of complete exterior solid faces. Each face may belong to only one obstacle.')
   if(old)make(body,'button','Delete obstacle').onclick=remove
   return
  }
  const region=list(body,'Surface',choices.map(x=>[x,x]),old?old.group:choices[0],()=>{if(!old)draw()})
  const kind=list(body,'Geometry',[['plane','Plane'],['pin','Pin']],old?.kind??'plane',draw)
  const fields=make(body,'div')
  const snapshot=()=>JSON.stringify([old,!!model.contact,!!model.steps,!!model.transient])
  const initial=snapshot()
  function draw(){
   fields.replaceChildren()
   const pin=kind.value==='pin',saved=old?.kind===kind.value?old:null
   const seed=saved??(pin?{origin:[0,0,0],axis:[0,0,1]}:region.value?plane(top,groups[region.value][0]):{})
   const vector=(name,values)=>{
    cap(fields,name)
    const row=make(fields,'div','','ehoriz')
    return ['X','Y','Z'].map((s,i)=>input(make(row,'label',s),values?.[i],()=>{}))
   }
   const origin=vector('Origin · mm',seed.origin)
   const dir=vector(pin?'Pin axis':'Inward normal',pin?seed.axis:seed.normal)
   const number=(name,x)=>input(label(fields,name),x,()=>{})
   const radius=pin&&number('Pin radius · mm',seed.radius)
   const bore=pin&&number('Bore radius · mm',seed.boreRadius)
   const penalty=!hard&&number('Penalty · N/mm³',old?.penalty??20000)
   make(fields,'small',pin?'Set the pin axis and radius. Leave bore radius blank for mesh gaps.':
    'The normal points into the allowed half-space. New planes use the first face. Check the entire region for initial penetration.')
   const auto=!model.steps&&!model.transient
   make(fields,'small',(auto?'Adding enables stepped analysis at 0.25, 0.5, 0.75 and 1. ':'')+
    'Contact method and load history are in Properties → Advanced analysis.')
   const actions=make(fields,'div','','ehoriz')
   const apply=make(actions,'button',old?'Apply changes':'Add obstacle')
   if(old)make(actions,'button','Delete').onclick=remove
   const error=make(fields,'small')
   error.setAttribute('role','alert')
   error.style.color='#a32b21'
   apply.onclick=()=>{
    try{
     if(snapshot()!==initial){render();note('Properties changed. Review the refreshed values before saving.');return}
     if(!region.value)throw Error('Select a free exterior group.')
     if(model.steps?.restart)throw Error('Start a new history before changing obstacles on a restart.')
     const read=a=>a.valueAsNumber
     const q={kind:kind.value,group:region.value,origin:origin.map(read),[pin?'axis':'normal']:dir.map(read)}
     if(pin){
      q.radius=read(radius)
      if(bore.value!==''||bore.validity.badInput)q.boreRadius=read(bore)
     }
     if(!hard)q.penalty=read(penalty)
     else if(old?.penalty!=null)q.penalty=old.penalty
     validate(model,top,q)
     if(auto)model.steps={factors:[.25,.5,.75,1]}
     if(old)obstacles[idx]=q
     else obstacles.push(q)
     model.obstacles=obstacles
     refresh(old?idx:obstacles.length-1)
    }catch(e){error.textContent=e.message}
   }
  }
  draw()
 }
 box.open=state.open
 if(box.open)render()
 box.ontoggle=()=>{
  if(!box.isConnected)return
  state.open=box.open
  if(box.open)render()
 }
}
})()
