// Project autosave, conflict and failure reporting, and the recovery slot
// that keeps the document replaced by New, Open or a Studio mesh.
function projectStorage({key,persist,indicator,report,restore,current,download}){
 const S=GFEMStorage,P=GFEMProject,json=JSON.stringify
 const main=S.slot({key}),backup=S.slot({key:key+'-previous',limit:1e6,guard:false})
 const alert=GFEMNotice.notice('pjStoreAlert',box=>document.getElementById('pjwork').before(box))
 const offer=GFEMNotice.notice('pjRecovery',box=>document.getElementById('pjwork').before(box))
 const unavailable='Autosave unavailable · Save project'
 let blocked='',why='',unreadable=null,latest=null,unsaved=false,loading=false,failure=''
 let kept=null,touched=false,exported=null,early
 const mark=on=>{unsaved=on;S.unsaved('project',on&&latest!==exported)}
 const saveAction=['Download project',()=>download(),'pjStoreSave']

 function fail(kind,reason){
  indicator.textContent=unavailable
  const text={
   conflict:'Autosave paused. This project was changed in another tab or window. Download your edits to keep them, then reload.',
   unreadable:'The autosaved project could not be read'+(reason?' ('+reason+')':'')+'. It is kept unchanged and autosave is off.',
   locked:'Autosave is off because this browser blocks storage. Download the project to keep your edits.',
   full:'Autosave failed. Browser storage is full or unavailable, so your edits will be lost when this page closes.'
  }[kind]
  const actions=[]
  if(kind==='unreadable'){
   if(unreadable!==null)actions.push(['Download unreadable save',()=>downloadText('gfem-unreadable-save.json',unreadable),'pjStoreRecover'])
   actions.push(['Discard and resume autosave',discard,'pjStoreDiscard','Overwrite the unreadable save with the current project'])
  }
  if(kind==='full')actions.push(['Retry',()=>write(latest),'pjStoreRetry'])
  if(!['unreadable','locked'].includes(kind)||unsaved)actions.push(saveAction)
  alert.show(text,actions,true)
  if(failure!==kind)report(text)
  failure=kind
 }
 function saved(){
  failure='';alert.hide();mark(false)
  indicator.textContent='Inputs saved in browser'
 }
 function discard(){
  blocked='';unreadable=null;failure='';alert.hide()
  write(latest??json(current()))
 }
 function write(text){
  if(!persist)return
  latest=text
  if(blocked){mark(true);fail(blocked,why);return}
  let result
  try{result=main.write(text)}catch(e){mark(true);fail(e.conflict?'conflict':'full');return}
  if(result===true)return saved()
  mark(true)
  indicator.textContent='Saving in browser…'
  result.then(()=>{if(!main.busy)saved()},e=>{mark(true);fail(e.conflict?'conflict':'full')})
 }
 function parse(text){
  if(!text)return null
  try{return P.parse(text)}catch(e){unreadable=text;refuse('unreadable',e.message);return null}
 }
 function refuse(kind,reason){
  blocked=kind;why=reason||''
  fail(kind,why)
 }
 function lost(e){
  if(e?.missing)refuse('unreadable',e.message)
  else refuse('locked')
 }
 // Start reading a spilled project before the workspace opens.
 if(persist){
  try{
   if(S.marked(P.storedValue(localStorage,key))){
    early=main.load()
    early.raw=main.raw
    early.pending.then(text=>{early.text=text;early.done=true},()=>{})
   }
  }catch{}
 }
 // Returns the stored project now, or null and calls `later` once IndexedDB answers.
 function open(later){
  loadKept()
  if(!persist)return null
  const result=early&&early.raw===P.storedValue(localStorage,key)?early:main.load()
  early=null
  if(!result.pending)return parse(result.text)
  if(result.done)return parse(result.text)
  loading=true
  indicator.textContent='Loading saved project…'
  result.pending.then(text=>{
   loading=false
   const doc=parse(text)
   later(doc)
  },e=>{loading=false;lost(e);later(null)})
  return null
 }

 const worth=doc=>!!doc&&doc.parts.length>0
 function show(){
  if(!kept){
   if(offer.hide())document.getElementById(document.getElementById('pjundo').disabled?'pjnew':'pjundo').focus({preventScroll:true})
   return
  }
  const text='Previous project: '+kept.name
  offer.show(text,[
   ['Restore previous project',()=>{
    try{restore(P.parse(kept.text),kept.study)}catch(e){report('Could not restore the previous project. '+e.message,true)}
   },'pjRestore',text],
   ['Discard',()=>keep(null),'pjForget','Forget the previous project']
  ])
 }
 function keep(entry){
  touched=true;kept=entry;show()
  if(!persist||blocked||main.stale())return
  try{Promise.resolve(entry?backup.write(json(entry)):backup.clear()).catch(()=>{})}catch{}
 }
 function loadKept(){
  if(!persist)return
  const accept=text=>{
   if(touched||!text)return
   try{
    const entry=JSON.parse(text)
    if(typeof entry?.text==='string'&&typeof entry.name==='string'){kept=entry;show()}
   }catch{}
  }
  const result=backup.load()
  if(result.pending)result.pending.then(accept,()=>{})
  else accept(result.text)
 }
 const entry=(doc,study)=>({name:doc.name,study:study??null,text:json(doc)})
 // Called for every change of document. Empty projects never displace the kept copy.
 function replaced(old,study,next,undo){
  if(!old)return
  const returning=!!kept&&kept.text===next
  if(undo&&!returning)return
  if(worth(old)){
   const item=entry(old,study)
   if(item.text!==next)return keep(item)
  }
  if(returning)keep(null)
 }
 return {
  open,write,replaced,
  exported(text){exported=text;if(unsaved)mark(true)},
  get loading(){return loading},
  get ok(){return persist&&!blocked},
  get restored(){return !!main.raw&&!blocked},
  stale:()=>persist&&!blocked&&main.stale()
 }
}
