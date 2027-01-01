// One dock for the whole workbench. No agent text is interpreted as markup.
;(()=>{
'use strict'
const ui=createGFEMDock(),owner=GFEMAgentProject
const cards=new Map()
let turn=null, connection='disconnected', pins=[], lastDoc, lastRevision, mcpAvailable=false
function make(parent,tag,text,cls){
 const el=document.createElement(tag)
 if(cls)el.className=cls
 if(text!=null)el.textContent=text
 parent.append(el)
 return el
}
function button(parent,text,run,cls){
 const b=make(parent,'button',text,cls)
 b.type='button'
 b.onclick=()=>{try{run()}catch(e){note(e.message)}}
 return b
}
const bottom=()=>{ui.log.scrollTop=ui.log.scrollHeight}
function line(text,cls){
 const el=make(ui.log,'div',text,cls)
 bottom()
 return el
}
function note(text){return line(text,'agent-note')}
function onChange(receipt){
 const row=cards.get(receipt.proposalId)
 if(!row)return
 row.actions.replaceChildren()
 row.heading.textContent=row.title+' · '+receipt.status
 cards.delete(receipt.proposalId)
}
function onReview(review){
 const {proposalId,changes,source,baseRevision,studyId}=review
 const title=({mcp:'External MCP',omp:'OMP',local:'Local'})[source]||'Proposal'
 const card=line('','agent-card')
 const heading=make(card,'strong',title+' · Review changes')
 make(card,'div','Project r'+baseRevision+(studyId?' · Study #'+studyId:''))
 const list=make(card,'ul')
 for(const change of changes)make(list,'li',change)
 const controls=make(card,'div',null,'agent-actions')
 cards.set(proposalId,{heading,actions:controls,title,source})
 button(controls,'Apply',()=>{
  if(ui.mode.value!=='review')throw Error('Switch to Review to apply changes.')
  if(source==='mcp'&&!ui.external.checked)throw Error('MCP access has been revoked.')
  reviews.apply(proposalId)
  note('Applied to Project. Use Project → Undo to restore the prior inputs. Results may need updating.')
 },'primary')
 button(controls,'Discard',()=>reviews.discard(proposalId))
 ui.open(true)
 bottom()
}
const reviews=GFEMAgentReview.create({read:owner.read,commit:owner.commit,onReview,onChange})
const actions=GFEMAgentActions.create(reviews)
function resetReviews(source){
 for(const [id,row] of cards){
  if(source&&row.source!==source)continue
  try{reviews.discard(id)}catch{onChange({proposalId:id,status:'expired'})}
 }
}
function sync(){
 const ctx=actions.context(),p=ctx.project
 if(lastDoc&&lastDoc!==p?.document){
  session.disconnect()
  pins=[]
  reviews.reset()
  ui.log.replaceChildren()
  ui.composer.value=''
  note('Project replaced. Start a new conversation to use the new document.')
 }
 if(lastRevision!=null&&lastRevision!==p?.revision){
  pins=[]
  for(const [id,row] of cards)reviews.status(id,row.source)
 }
 lastDoc=p?.document
 lastRevision=p?.revision
 const target=p?p.name+(p.studyId?' · #'+p.studyId:' · empty')+' · r'+p.revision:'Open Project to edit a model'
 ui.context.textContent='Viewing '+[ctx.label,ctx.subpage].filter(Boolean).join(' / ')+'\nTarget  '+target
 ui.pins.replaceChildren()
 if(p?.selection&&!pins.some(x=>x.key===p.selection.key&&x.studyId===p.studyId)&&pins.length<6)
  button(ui.pins,'+ '+p.selection.label,()=>{pins.push({...p.selection,studyId:p.studyId});sync()})
 for(const pin of pins)button(ui.pins,'#'+pin.studyId+' '+pin.label+' ×',()=>{pins=pins.filter(x=>x!==pin);sync()})
}
function controls(){
 const live=connection==='connected'
 ui.status.textContent=live?'OMP connected':connection==='connecting'?'Connecting…':'Local commands'
 ui.connect.hidden=!session.available||connection!=='disconnected'
 ui.disconnect.hidden=connection==='disconnected'
 ui.external.disabled=!live||!mcpAvailable
 ui.external.title=mcpAvailable?'Allow the paired MCP client to read this workbench and propose changes in Review mode.':'Start the companion with GFEM_MCP_TOKEN to use MCP.'
 ui.send.disabled=!!turn
 ui.stop.hidden=!turn
 ui.composer.placeholder=live?'Ask about this model…':'Type /help for local commands'
}
function finish(message){
 if(turn?.indicator)turn.indicator.remove()
 turn=null
 if(message)note(message)
 controls()
}
function onState(state,message){
 connection=state
 if(state==='disconnected'){
  ui.external.checked=false
  resetReviews('mcp')
  resetReviews('omp')
  finish(message||'Disconnected. Local commands are available.')
 }
 controls()
}
function onEvent(event){
 if(event.type==='ready'){mcpAvailable=!!event.mcpAvailable;controls();return}
 if(!turn||turn.id!==event.turnId)return
 if(event.type==='delta'){
  if(!turn.answer){turn.indicator.remove();turn.answer=line('','agent-answer')}
  const follow=ui.log.scrollHeight-ui.log.scrollTop-ui.log.clientHeight<72
  turn.answer.append(document.createTextNode(event.text))
  if(follow)bottom()
 }else if(event.type==='done')finish()
 else if(event.type==='error')finish(event.text||'OMP could not complete the request.')
}
function onCall(name,args,{source,turnId}){
 const remote=source==='mcp'
 if(connection!=='connected'||(remote?!ui.external.checked:source!=='omp'||!turn||turnId!==turn.id))
  return {ok:false,code:'ACCESS_DENIED',message:'This request is no longer active.'}
 const mode=ui.mode.value==='ask'||(!remote&&turn.context.mode==='ask')?'ask':'review'
 const result=actions.call(name,args,{source,mode,context:remote?null:turn.context})
 if(name!=='propose'||!result.ok)note((remote?'MCP':'OMP')+' · '+name+(result.ok?'':' · '+result.message))
 return result
}
const session=GFEMAgentConnection.create({onState,onEvent,onCall})
function send(){
 const text=ui.composer.value.trim()
 if(turn||!text)return
 const context={...actions.context(),mode:ui.mode.value,pins:[...pins]}
 if(!text.startsWith('/')&&connection!=='connected'){
  note(session.available?'Connect OMP to send this question.':'Open the private link printed by npm run assistant for OMP chat. Type /help for local commands.')
  return
 }
 ui.composer.value=''
 line(text,'agent-user')
 if(text.startsWith('/')){
  try{
   const message=GFEMAgentLocal.run(text,context,(name,args)=>actions.call(name,args,{source:'local',mode:context.mode,context}))
   if(message)line(message,'agent-answer')
  }catch(e){note(e.message)}
  return
 }
 turn={id:crypto.randomUUID(),context,indicator:note('OMP is working…')}
 controls()
 try{session.prompt({turnId:turn.id,text,context})}catch(e){finish(e.message)}
}
ui.composer.maxLength=8000
ui.composer.onkeydown=e=>{
 if(e.isComposing)return
 if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}
}
ui.connect.onclick=()=>{try{session.connect()}catch(e){note(e.message)}}
ui.disconnect.onclick=()=>session.disconnect()
ui.send.onclick=send
ui.stop.onclick=()=>{session.abort();finish('Stopped the reply. Review any pending edits separately.')}
ui.external.onchange=()=>{
 session.allowExternal(ui.external.checked)
 if(!ui.external.checked)resetReviews('mcp')
 note(ui.external.checked?'MCP can now read this workbench. Edits still require local review.':'External MCP access off.')
}
ui.mode.onchange=()=>note(ui.mode.value==='ask'?'Ask mode · inspection only.':'Review mode · proposed edits require your approval.')
for(const [title,command] of [['Inspect','/inspect'],['New plate','/bore'],['New bracket','/bracket'],['Help','/help']]){
 button(ui.suggestions,title,()=>{
  if(ui.composer.value.trim()||turn){note('Send or clear the current draft first.');return}
  ui.composer.value=command;send()
 })
}
window.addEventListener('gfem:project',sync)
document.getElementById('pages').addEventListener('click',()=>queueMicrotask(sync))
const subpages=document.getElementById('gfemSubpages')
new MutationObserver(sync).observe(subpages.querySelector('.subTrail'),{childList:true,characterData:true,subtree:true})
new MutationObserver(sync).observe(subpages,{attributes:true,attributeFilter:['hidden']})
window.addEventListener('pagehide',()=>session.disconnect())
sync();controls()
line('Select a region in Project to attach it here, or start with a plate or bracket. You review every model change.','agent-answer')
note(session.available?'Connect OMP to send prompts and requested model summaries to your configured provider.':'Local commands work offline. For OMP, open the private companion link. No computations start from chat.')
if(session.available)ui.open(true)
})()
