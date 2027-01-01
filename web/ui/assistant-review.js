;(()=>{
'use strict'
const planner=typeof module!=='undefined'?require('../../src/project/agent-plan'):globalThis.GFEMAgentPlan
const reject=(code,message)=>{throw Object.assign(Error(message),{code})}
function create({read,commit,onReview,onChange}){
 const records=new Map(),requests=new Map()
 const receipt=row=>({proposalId:row.id,status:row.state,source:row.source,baseRevision:row.revision,studyId:row.studyId})
 function close(row,state){
  row.state=state;row.candidate=null
  const r=receipt(row)
  onChange(r)
  return r
 }
 function requirePending(id){
  const row=records.get(id)
  if(!row||row.state!=='pending')reject('EXPIRED','This proposal is no longer pending.')
  if(Date.now()>=row.expiry){close(row,'expired');reject('EXPIRED','The proposal expired. Review a new one.')}
  return row
 }
 function stage(args,source){
  const {document,baseRevision,studyId,requestId,operations}=args
  if(typeof requestId!=='string'||!requestId.trim()||requestId.length>96)reject('INVALID_INPUT','Supply a unique requestId.')
  const key=JSON.stringify([source,document,requestId])
  const signature=JSON.stringify([baseRevision,studyId,operations])
  if(signature.length>32000)reject('LIMIT','Smaller changes are required.')
  if(requests.has(key)){
   const old=records.get(requests.get(key))
   if(old.signature!==signature)reject('ID_CONFLICT','This request ID is already in use.')
   return status(old.id,source)
  }
  const s=read()
  if(!s||document!==s.document||baseRevision!==s.revision)reject('STALE_TARGET','Project inputs changed.')
  if(s.dirty||s.busy)reject('DIRTY_EDITOR','Finish the active edit or study first.')
  if(s.studyId!==studyId)reject('STALE_TARGET','Select the target study in Project before staging edits.')
  let count=0
  for(const item of records.values()){
   if(item.state==='pending'&&(item.revision!==s.revision||item.expiry<=Date.now()))close(item,'expired')
   if(item.state==='pending')count++
  }
  if(count>=3)reject('LIMIT','Review or discard an outstanding change first.')
  if(records.size>=256)reject('LIMIT','Reopen this project to begin a new review session.')
  const candidate=planner.plan(s.project,studyId,operations)
  const id=crypto.randomUUID()
  const row={id,document,revision:baseRevision,studyId,signature,candidate,source,state:'pending',expiry:Date.now()+10*60*1000}
  records.set(id,row);requests.set(key,id)
  const summary={...receipt(row),document,changes:candidate.changes}
  // Geometry stays local. Only the receipt and change list cross the connection.
  onReview(summary,candidate)
  return summary
 }
 function status(id,source){
  const row=records.get(id)
  if(!row||row.source!==source)reject('UNKNOWN_PROPOSAL','Unknown proposal.')
  if(row.state==='pending'&&(row.expiry<=Date.now()||read()?.revision!==row.revision))return close(row,'expired')
  return receipt(row)
 }
 function apply(id){
  const row=requirePending(id),s=read()
  if(!s||s.document!==row.document||s.revision!==row.revision||s.studyId!==row.studyId){
   close(row,'expired')
   reject('STALE_TARGET','The study or inputs changed. Review a fresh proposal.')
  }
  if(s.dirty||s.busy)reject('DIRTY_EDITOR','Finish the current edit or study first.')
  commit(row.document,row.revision,row.candidate.project,row.candidate.studyId)
  const result=close(row,'applied')
  for(const other of records.values())if(other.state==='pending')close(other,'superseded')
  return result
 }
 function discard(id){return close(requirePending(id),'discarded')}
 function reset(){
  for(const row of records.values())if(row.state==='pending')close(row,'expired')
  records.clear();requests.clear()
 }
 return {stage,status,apply,discard,reset}
}
const api={create}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMAgentReview=api
})()
