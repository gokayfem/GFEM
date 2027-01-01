;(()=>{
'use strict'
const cache=new WeakMap()
globalThis.equationEditor=function({model,p,make,cap,label,list,props,conditions,changed,message}){
 if(model.nodes.length<2)return
 if(!cache.has(model))cache.set(model,{open:false,index:0,a:1,b:2,kind:'tie'})
 const draft=cache.get(model),eq=model.equations||[]
 const box=make(p,'details')
 box.open=draft.open;box.ontoggle=()=>{if(box.isConnected)draft.open=box.open}
 make(box,'summary','Node couplings · '+eq.length,'ecap').style.cursor='pointer'
 const refresh=()=>{draft.open=true;conditions();props();changed()}
 if(eq.length){
  const i=Math.min(draft.index,eq.length-1)
  const desc=k=>{
   const e=eq[k];if(!e||!['linear','tie','rigid'].includes(e.kind))return 'Invalid equation'
   return e.kind==='linear'?'Linear equation':e.kind+' · '+(e.master+1)+' → '+(e.slave+1)
  }
  if(eq.length<300)list(box,'Existing coupling',eq.map((e,j)=>[j,(j+1)+' · '+desc(j)]),i,
    v=>{draft.index=+v;draft.open=true;conditions()})
  else{
   const a=make(label(box,'Entry'),'input')
   a.type='number';a.value=i+1
   a.onchange=()=>{if(Number.isInteger(+a.value)&&+a.value>=1&&+a.value<=eq.length){draft.index=+a.value-1;draft.open=true;conditions()}else a.value=i+1}
   make(box,'small',desc(i))
  }
  const ctl=make(box,'div','','econtrol')
  make(ctl,'button','Remove coupling').onclick=()=>{
   eq.splice(i,1)
   if(!eq.length)delete model.equations
   refresh()
  }
 }
 cap(box,'New coupling')
 const modes=[['tie','Tie all'],['rigid','Rigid arm'],...['X','Y','Z','Rx','Ry','Rz'].map((name,j)=>[''+j,'Equal '+name])]
 list(box,'Relation',modes,draft.kind,v=>draft.kind=v)
 const id=(k,title)=>{
  const a=make(label(box,title),'input');a.type='number';a.min=1;a.max=model.nodes.length
  a.step=1;a.value=draft[k];a.oninput=()=>draft[k]=a.valueAsNumber
 }
 id('a','Reference node');id('b','Coupled node')
 make(box,'small','IDs start at 1. Probe an element to see IDs. Rigid arms use small rotations at the reference node.')
 make(make(box,'div','','econtrol'),'button','Add coupling').onclick=()=>{
  const master=draft.a-1,slave=draft.b-1,kind=draft.kind
  if(![master,slave].every(i=>Number.isInteger(i)&&i>=0&&i<model.nodes.length)||master===slave){
   message('Select two different node IDs in this mesh.',true);return
  }
  const item=kind==='tie'||kind==='rigid'?{kind,master,slave}:
   {kind:'linear',terms:[[master,+kind,1],[slave,+kind,-1]],value:0}
  draft.index=eq.length
  ;(model.equations??=[]).push(item)
  refresh()
 }
}
})()
