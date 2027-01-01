// One dock for the whole workbench. No agent text is interpreted as markup.
;(()=>{
'use strict'
const ui=createGFEMDock(),owner=GFEMAgentProject
const cards=new Map()
const references=createGFEMReferences(ui,note)
let turn=null, connection='disconnected', pins=[], lastDoc, lastRevision, mcpAvailable=false
// The provider and model shown to the user. Sending after seeing them confirms the choice.
let model=null, modelError=''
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
function preview(parent,state,label){
 if(!state?.studyId)return
 try{
  GFEMAgentPreview(parent,state.project,state.studyId,label)
  bottom()
 }catch{
  make(parent,'div','Mesh preview unavailable for this study.','agent-note')
 }
}
function inspectPreview(result){
 if(result.ok&&result.model?.study){
  const current=owner.read()
  if(current?.document===result.document&&current.revision===result.revision)
   preview(line('','agent-snapshot'),{project:current.project,studyId:result.studyId},'Study #'+result.studyId+' · r'+result.revision)
 }
}
function onReview(review,candidate){
 const {proposalId,changes,source,baseRevision,studyId}=review
 const title=({mcp:'External MCP',omp:'OMP',local:'Local'})[source]||'Proposal'
 const card=line('','agent-card')
 const heading=make(card,'strong',title+' · Review changes')
 make(card,'div','Project r'+baseRevision+(studyId?' · Study #'+studyId:''))
 preview(card,candidate,'Proposed · #'+candidate.studyId)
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
 // Keep the preview visible even when a review is taller than the log.
 card.scrollIntoView({block:'start'})
 if(turn)turn.review=card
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
  references.clear()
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
 const geometry=ctx.workspace==='geometry'&&!ctx.subpage
 ui.suggestions.hidden=geometry
 ui.critique.hidden=!geometry
 ui.context.textContent=geometry?'Geometry Generation · '+(document.getElementById('geoLabel').textContent||'Surface'):'Viewing '+[ctx.label,ctx.subpage].filter(Boolean).join(' / ')+'\nTarget  '+target
 ui.pins.replaceChildren()
 if(p?.selection&&!pins.some(x=>x.key===p.selection.key&&x.studyId===p.studyId)&&pins.length<6)
  button(ui.pins,'+ '+p.selection.label,()=>{pins.push({...p.selection,studyId:p.studyId});sync()})
 for(const pin of pins)button(ui.pins,'#'+pin.studyId+' '+pin.label+' ×',()=>{pins=pins.filter(x=>x!==pin);sync()})
}
function controls(){
 const live=connection==='connected'
 ui.status.textContent=live?(model?'OMP connected':modelError?'OMP unavailable':'Starting OMP…'):connection==='connecting'?'Connecting…':'Local commands'
 ui.provider.hidden=!live
 ui.provider.textContent=!live?'':model?'Provider '+model.provider+' · Model '+model.id+'. Sending shares your message, context and requested summaries with this provider.'
  :modelError?'OMP chat is unavailable. Local commands still work.':'Finding the OMP provider and model…'
 ui.connect.hidden=!session.available||connection!=='disconnected'
 ui.disconnect.hidden=connection==='disconnected'
 ui.external.parentElement.hidden=!live||!mcpAvailable
 ui.external.title=mcpAvailable?'Allow the paired MCP client to read this workbench and propose changes in Review mode.':'Start the companion with GFEM_MCP_TOKEN to use MCP.'
 ui.send.disabled=!!turn
 ui.stop.hidden=!turn||!!turn.stopping
 ui.composer.placeholder=live&&!modelError?'Ask about this model…':'Type /help for local commands'
}
function finish(message){
 if(turn?.indicator)turn.indicator.remove()
 turn=null
 if(message)note(message)
 controls()
}
// Return an unsent or unanswered message to the composer.
function restore({draft,images,echo}){
 const current=ui.composer.value
 ui.composer.value=current.trim()?[draft,current].filter(Boolean).join('\n'):draft
 if(images.length&&!references.restore(images))note('Attach the reference images again before resending.')
 echo.remove()
}
function onState(state,message){
 connection=state
 model=null;modelError=''
 if(state==='disconnected'){
  ui.external.checked=false
  GFEMGeometryStudio.discard()
  resetReviews('mcp')
  resetReviews('omp')
  finish(message||'Disconnected. Local commands are available.')
 }
 controls()
}
function onEvent(event){
 if(event.type==='ready'){mcpAvailable=!!event.mcpAvailable;controls();return}
 if(event.type==='model'){
  if(model||modelError)return
  const {provider,model:id}=event
  if(!event.error&&typeof provider==='string'&&provider&&typeof id==='string'&&id)model={provider,id}
  else note(modelError=typeof event.error==='string'&&event.error||'OMP did not report a model. Reconnect to try again.')
  controls();return
 }
 if(!turn||turn.id!==event.turnId)return
 if(turn.stopping){
  if(event.type==='done'||event.type==='error')finish(event.type==='error'&&event.text||'Stopped the reply. Review any pending edits separately.')
  return
 }
 if(event.type==='delta'){
  if(!turn.answer){turn.indicator.remove();turn.answer=turn.review?make(ui.log,'div','','agent-answer'):line('','agent-answer')}
  const follow=!turn.review&&ui.log.scrollHeight-ui.log.scrollTop-ui.log.clientHeight<72
  turn.answer.append(document.createTextNode(event.text))
  if(follow)bottom()
 }else if(event.type==='done')finish()
 else if(event.type==='error'){
  if(event.rejected||!turn.answer&&!turn.used)restore(turn)
  finish(event.text||'OMP could not complete the request.')
 }
}
async function onCall(name,args,{source,turnId}){
 const remote=source==='mcp'
 if(connection!=='connected'||(remote?!ui.external.checked:source!=='omp'||!turn||turn.stopping||turnId!==turn.id))
  return {ok:false,code:'ACCESS_DENIED',message:'This request is no longer active.'}
 const mode=ui.mode.value==='ask'||(!remote&&turn.context.mode==='ask')?'ask':'review'
 const request=turn
 if(!remote)turn.used=true
 const active=()=>connection==='connected'&&turn===request&&!request.stopping&&ui.mode.value==='review'&&!GFEMAgentWorkspaces.current().subpage
 const result=await actions.call(name,args,{source,mode,context:remote?null:turn.context,active})
 if(name==='stage_geometry'&&result.ok){
  if(result.replacesScene)note('Use geometry replaces the entire scene with one mesh and the base finish. Undo restores the scene.')
  note('Preview ready · '+result.name+' · Choose Use geometry or Discard in Geometry Generation.')
  if(window.innerWidth<1100)ui.open(false)
 }
 if(!['propose','stage_geometry'].includes(name)||!result.ok)note((remote?'MCP':'OMP')+' · '+name+(result.ok?'':' · '+result.message))
 if(name==='inspect'&&result.ok&&result.model?.study&&turn&&!turn.previewed){
  inspectPreview(result)
  turn.previewed=true
 }
 return result
}
const session=GFEMAgentConnection.create({onState,onEvent,onCall})
function send(){
 if(references.busy)return note('Wait for the image to finish loading.')
 const text=ui.composer.value.trim()||(references.count?'Use the reference images to model this part in GFEM. Ask for any missing dimensions.':'')
 if(references.count&&text.startsWith('/'))return note('Use a question with images or remove them before a local command.')
 if(turn||!text)return
 const context={...actions.context(),mode:ui.mode.value,pins:[...pins]}
 if(!text.startsWith('/')&&connection!=='connected'){
  note(session.available?'Connect OMP to send this question.':'Open the private link printed by npm run assistant for OMP chat. Type /help for local commands.')
  return
 }
 if(!text.startsWith('/')&&!model){
  note(modelError||'Wait for OMP to show its provider and model, then send.')
  return
 }
 const draft=ui.composer.value
 ui.composer.value=''
 const echo=line(text,'agent-user')
 const images=references.take(echo)
 if(text.startsWith('/')){
  try{
   const message=GFEMAgentLocal.run(text,context,(name,args)=>{
    const result=actions.call(name,args,{source:'local',mode:context.mode,context})
    if(name==='inspect')inspectPreview(result)
    return result
   })
   if(message)line(message,'agent-answer')
  }catch(e){note(e.message)}
  return
 }
 turn={id:crypto.randomUUID(),context,draft,images,echo,indicator:note('OMP is working…')}
 controls()
 try{session.prompt({turnId:turn.id,text,context,images,model:model.provider+'/'+model.id})}catch(e){restore(turn);finish(e.message)}
}
ui.composer.maxLength=8000
ui.composer.onkeydown=e=>{
 if(e.isComposing)return
 if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}
}
ui.connect.onclick=()=>{try{session.connect()}catch(e){note(e.message)}}
ui.disconnect.onclick=()=>session.disconnect()
ui.send.onclick=send
ui.stop.onclick=()=>{
 if(!turn||turn.stopping)return
 // Keep the turn until the companion confirms that it ended.
 try{session.abort()}catch{session.disconnect();return}
 turn.stopping=true
 turn.indicator.remove()
 turn.indicator=note('Stopping…')
 controls()
}
ui.external.onchange=()=>{
 session.allowExternal(ui.external.checked)
 if(!ui.external.checked)resetReviews('mcp')
 note(ui.external.checked?'MCP can now read this workbench. Edits still require local review.':'External MCP access off.')
}
ui.mode.onchange=()=>{if(ui.mode.value==='ask')GFEMGeometryStudio.discard();note(ui.mode.value==='ask'?'Ask mode · inspection only.':'Review mode · proposed edits require your approval.')}
for(const [title,command] of [['Inspect','/inspect'],['New plate','/bore'],['New bracket','/bracket'],['Help','/help']]){
 button(ui.suggestions,title,()=>{
  if(ui.composer.value.trim()||references.count||references.busy||turn){note('Send or clear the current draft first.');return}
  ui.composer.value=command;send()
 })
}
window.addEventListener('gfem:geometry-review',e=>{note('Geometry '+e.detail+'.');sync()})
window.addEventListener('gfem:geometry',sync)
window.addEventListener('gfem:project',sync)
document.getElementById('pages').addEventListener('click',()=>queueMicrotask(sync))
const subpages=document.getElementById('gfemSubpages')
new MutationObserver(sync).observe(subpages.querySelector('.subTrail'),{childList:true,characterData:true,subtree:true})
new MutationObserver(sync).observe(subpages,{attributes:true,attributeFilter:['hidden']})
window.addEventListener('pagehide',()=>session.disconnect())
sync();controls()
line('Describe a shape in Geometry Generation, or open Project to edit a study. You review every model change.','agent-answer')
note(session.available?'Connect OMP to send prompts and requested model summaries to your configured provider.':'Local commands work offline. For OMP, open the private companion link. No computations start from chat.')
if(session.available)ui.open(true)
})()
