;(()=>{
'use strict'
let dismissPrevious
const fmt=x=>Number(x.toPrecision(6)).toString()
function add(parent,tag,value,cls){
 const node=document.createElement(tag)
 if(value!==undefined)node.textContent=value
 if(cls)node.className=cls
 parent.append(node)
 return node
}
function metrics(block,values){
 const list=add(block,'dl')
 for(const [term,value] of values){
  const item=add(list,'div')
  add(item,'dt',term)
  add(item,'dd',value)
 }
}
function individualLoads(body,r){
 if(!r.loads?.length)return
 const details=add(body,'details',undefined,'ck-loads')
 add(details,'summary','Individual loads ('+r.loads.length+')')
 details.ontoggle=()=>{
  if(!details.open)return
  details.ontoggle=null
  const grid=add(details,'div',undefined,'ck-grid')
  grid.tabIndex=0
  const table=add(grid,'table')
  table.setAttribute('aria-label','Individual loads at input amplitude')
  const head=table.createTHead().insertRow()
  const cols=r.forceN?['Force (N) · X, Y, Z','Moment (N·mm) · X, Y, Z']:['Axial force (N)']
  for(const title of ['Load','Region','Area (mm²)',...cols])add(head,'th',title).scope='col'
  const rows=table.createTBody()
  const more=add(details,'button','Show more loads')
  function appendRows(){
   const start=rows.rows.length
   r.loads.slice(start,start+100).forEach((q,i)=>{
    const tr=rows.insertRow()
    const result=q.forceN?[q.forceN.map(fmt).join(', '),q.momentNmm.map(fmt).join(', ')]:[fmt(q.axialN)]
    for(const v of [(start+i+1)+'. '+q.kind,q.region,q.area==null?'—':fmt(q.area),...result])add(tr,'td',v)
   })
   more.hidden=rows.rows.length===r.loads.length
  }
  more.onclick=appendRows
  appendRows()
 }
}
function reportView(body,r,focus){
 add(body,'h3',r.name)
 add(body,'div',r.study+' · '+r.nodes+' nodes · '+r.elements+' elements · '+r.free+' free of '+r.dofs+' DOFs','ck-note')
 if(r.issues.length){
  const list=add(body,'ul',undefined,'ck-issues')
  for(const q of r.issues.slice(0,100)){
   const row=add(list,'li',undefined,q.severity==='error'?'ck-error':'ck-warning')
   add(row,'strong',q.severity==='error'?'Error · ':'Warning · ')
   row.append(q.message)
  }
  if(r.issues.length>100)add(list,'li','Export JSON to review all '+r.issues.length+' issues.')
 }
 add(body,'h3','Support screening · '+r.bodies.length+' component'+(r.bodies.length===1?'':'s'))
 const table=add(add(body,'div',undefined,'ck-grid'),'table')
 table.setAttribute('aria-label','Connected components and support rank deficits')
 const head=table.createTHead().insertRow()
 for(const name of ['First element','Elements','Nodes','Free rigid motions'])add(head,'th',name).scope='col'
 const rows=table.createTBody()
 for(const b of r.bodies.slice(0,100)){
  const tr=rows.insertRow()
  for(const v of [b.firstElement,b.elements,b.nodes,b.rigidDeficit??'Unchecked'])add(tr,'td',v)
 }
 if(r.bodies.length>100)add(body,'div','First 100 shown. Export JSON for all components.','ck-note')
 if(r.factor)add(body,'div','Stiffness · '+(r.factor.method==='prescribed'?'all coordinates prescribed':r.factor.method==='pcg'?'PCG operator prepared':r.factor.method+' factorization completed'),'ck-note')
 add(body,'h3','Applied loads at input amplitude')
 if(r.forceN){
  const table=add(add(body,'div',undefined,'ck-grid'),'table')
  table.setAttribute('aria-label','Load resultants about the origin')
  const row=table.createTHead().insertRow()
  for(const label of ['Resultant','X','Y','Z'])add(row,'th',label).scope='col'
  const rows=table.createTBody()
  for(const [label,v] of [['Force (N)',r.forceN],['Moment (N·mm)',r.momentNmm]]){
   const tr=rows.insertRow()
   add(tr,'td',label)
   for(const x of v)add(tr,'td',fmt(x))
  }
 }else add(body,'div','Axial force · '+fmt(r.axialN)+' N')
 individualLoads(body,r)
 add(body,'h3','Continuum mesh quality')
 const q=r.quality
 if(q){
  metrics(body,[['Min. scaled Jacobian',fmt(q.minScaled)],['Max. column ratio',fmt(q.maxColumnRatio)],['Samples',q.sampled]])
  if(focus){
   const jump=add(body,'button','View minimum at element '+q.element)
   jump.onclick=()=>focus(q.element-1)
  }else add(body,'div','Minimum at element '+q.element,'ck-note')
 }else add(body,'div','No continuum quadrature points to sample.','ck-note')
 add(body,'h3','Scope and limits')
 const scope=add(body,'ul',undefined,'ck-note')
 for(const s of r.scope)add(scope,'li',s)
}
globalThis.checkElements=function checkElements(modelGetter,focusElement){
 dismissPrevious?.()
 const dlg=add(document.body,'dialog')
 dlg.id='modelCheck'
 dlg.setAttribute('aria-labelledby','ckTitle')
 const top=add(dlg,'div',undefined,'ck-bar')
 add(top,'h2','Model check').id='ckTitle'
 const close=add(top,'button','Cancel')
 const status=add(dlg,'div','Checking model…','ck-status')
 status.setAttribute('role','status')
 const body=add(dlg,'div',undefined,'ck-body')
 body.tabIndex=0
 const footer=add(dlg,'div',undefined,'ck-actions')
 footer.hidden=true
 const save=add(footer,'button','Export report JSON')
 let job
 function stop(){
  job?.terminate()
  job=null
 }
 function dismiss(){
  stop()
  if(dismissPrevious===dismiss)dismissPrevious=null
  if(dlg.open)GFEMPages.close(dlg)
  dlg.remove()
 }
 dismissPrevious=dismiss
 close.onclick=dismiss
 dlg.oncancel=e=>{e.preventDefault();dismiss()}
 dlg.onclose=dismiss
 GFEMPages.open(dlg,'Model check')
 function fail(message){
  stop()
  close.textContent='Close'
  status.classList.add('ck-error')
  status.textContent='Check failed'
  body.textContent=message
 }
 try{
  const model=modelGetter()
  const source=document.getElementById('elengine').textContent+
   '\n;self.onmessage=e=>{try{postMessage({report:ElementLibrary.inspect(e.data)})}catch(err){postMessage({error:err.message||String(err)})}}'
  const url=URL.createObjectURL(new Blob([source],{type:'application/javascript'}))
  try{job=new Worker(url)}finally{URL.revokeObjectURL(url)}
  job.onerror=e=>{if(job&&dlg.open)fail(e.message||'Unable to start model check.')}
  job.onmessageerror=()=>{if(job&&dlg.open)fail('Could not read worker response.')}
  job.onmessage=({data})=>{
   if(!job||!dlg.open)return
   stop()
   if(data.error)return fail(data.error)
   const r=data.report
   const errors=r.issues.filter(q=>q.severity==='error').length
   const warnings=r.issues.length-errors
   status.classList.add(errors?'ck-error':warnings?'ck-warning':'ck-clear')
   status.textContent=r.issues.length?errors+' error(s) · '+warnings+' warning(s)':'No issues found within check scope'
   close.textContent='Close'
   reportView(body,r,focusElement?index=>{dismiss();focusElement(index)}:null)
   footer.hidden=false
   save.onclick=()=>{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}))
    link.download='model-check.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
   }
  }
  job.postMessage(model)
 }catch(e){fail(e?.message||String(e))}
}
})()
