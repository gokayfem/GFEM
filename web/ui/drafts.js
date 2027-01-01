// Autosaved drafts for Elements and Geometry. A stored draft is offered after
// reload and never replaces the default startup model on its own.
;(()=>{
'use strict'
const S=GFEMStorage,get=id=>document.getElementById(id)
const demo=document.documentElement.dataset.startMedia==='yes'||['#media','#film','#stress','#adaptive'].includes(location.hash)||document.documentElement.dataset.demo==='adaptive'
const when=at=>new Date(at).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})

// Two records per workspace: the working draft and one earlier copy.
function drafts({name,noun,mount,inline,apply,fail}){
 const key='gfem-draft-'+name,spare=key+'-previous'
 const bar=GFEMNotice.notice(name+'Draft',mount,inline)
 let live=null,offer=null,previous=null,broken=false,exported=null,timer=null,later=null,started=false,waiting=null,restoring=false,queue=Promise.resolve()
 // Session-only context, such as a project link, stays out of storage.
 const links=new WeakMap()
 const renew=d=>{const copy={...d,at:Date.now()};if(links.has(d))links.set(copy,links.get(d));return copy}
 const content=d=>d?d.text+'\n'+(d.pending??''):''
 const same=(a,b)=>!!a&&!!b&&content(a)===content(b)
 function store(k,value){
  if(demo)return
  const run=()=>value?S.db.put(k,value):S.db.remove(k)
  queue=(waiting?waiting.then(run):run()).then(()=>{if(k===key&&broken){broken=false;sync()}},()=>{if(k===key&&value){broken=true;sync()}})
 }
 function sync(){
  S.unsaved(key,broken&&!!live&&content(live)!==exported)
  const target=offer||previous,actions=[]
  let text=''
  if(broken&&live)text='Draft autosave failed. Save to a file before closing.'
  if(target){
   text=text||(offer?'Unsaved '+noun+' draft: ':'Previous '+noun+': ')+target.name+' · '+when(target.at)
   actions.push([offer?'Restore draft':'Restore previous '+noun,restore,name+'Restore',text])
   actions.push([inline?'×':'Discard',forget,name+'Discard','Discard this '+(offer?'draft':'copy')])
  }
  if(!text){if(bar.hide())fail.focus?.();return}
  bar.show(text,actions,broken&&!!live)
  get(name+'Discard')?.setAttribute('aria-label','Discard '+(offer?'draft':'previous '+noun))
 }
 function keep(d){previous=d;store(spare,d)}
 function forget(){
  if(offer){offer=null;store(key,live)}else keep(null)
  sync()
 }
 function restore(){
  flush()
  const target=offer||previous
  if(!target)return
  const old=live
  try{
   restoring=true
   apply(target,links.get(target))
  }catch(e){fail(e.message);return}finally{restoring=false}
  offer=null;live=renew(target)
  keep(old&&!same(old,target)?old:null)
  store(key,live);sync()
 }
 function save(d){
  if(restoring)return
  // Editing over an unanswered offer moves that draft aside.
  if(offer){if(!same(offer,d))keep(offer);offer=null}
  live=renew(d)
  store(key,live);sync()
 }
 function flush(){
  clearTimeout(timer);timer=null
  if(later){const f=later;later=null;f()}
 }
 window.addEventListener('pagehide',flush)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
 return {
  start(){
   if(started||demo)return
   started=true
   const valid=d=>d&&typeof d.text==='string'?d:null
   // Writes wait for this read so an earlier draft is never overwritten unseen.
   waiting=Promise.all([S.db.get(key),S.db.get(spare)]).then(([a,b])=>{
    waiting=null
    a=valid(a);b=valid(b)
    if(a&&!same(a,live)){
     if(!live&&!previous)offer=a
     else if(!previous)keep(a)
    }
    previous??=b
    sync()
   },()=>{waiting=null})
  },
  save(d,link){later=null;clearTimeout(timer);if(link)links.set(d,link);save(d)},
  defer(f){later=f;clearTimeout(timer);timer=setTimeout(flush,400)},
  flush,
  // The working model was replaced by something the user has not edited.
  replaced(){
   flush()
   if(restoring||!live)return
   keep(live);live=null;broken=false
   store(key,null);sync()
  },
  // The working model now lives elsewhere, such as in a project.
  settled(){later=null;flush();if(live){live=null;broken=false;store(key,null);sync()}},
  exported(){flush();exported=content(live);sync()},
  get live(){return live},
  get restoring(){return restoring},
  idle:()=>{flush();return queue}
 }
}

function elements({read,load,report,focus}){
 const fail=Object.assign(m=>report(m,true),{focus})
 const d=drafts({name:'elements',noun:'model',mount:GFEMNotice.rail('elscene'),inline:true,apply:load,fail})
 const snap=pending=>{
  const {model,type,link}=read()
  d.save({name:String(model.name||'Structural model').slice(0,120),type,text:JSON.stringify(model),...(pending!=null?{pending}:{})},link)
 }
 return {
  start:d.start,replaced:d.replaced,settled:d.settled,exported:d.exported,idle:d.idle,
  edited(){snap()},
  typing(source){d.defer(()=>snap(source.value))}
 }
}

function geometry({read,load,report}){
 const fail=Object.assign(m=>report(m,true),{focus:()=>get('geoCanvas').focus({preventScroll:true})})
 const d=drafts({name:'geometry',noun:'geometry',mount:box=>get('geoReview').after(box),inline:false,fail,
  apply:item=>{load(JSON.parse(item.text),item.key,item.pending);seen=read().recipe}})
 let seen,cache
 function check(){
  const now=read()
  if(!now||now.pending)return
  d.start()
  const {recipe,key,edited,text,name}=now
  if(text==null)d.flush()
  if(!edited&&text==null&&!d.live)return
  if(recipe===seen&&text==null&&d.live?.pending==null)return
  if(cache?.recipe!==recipe)cache={recipe,text:JSON.stringify(recipe)}
  seen=recipe
  if(!edited&&text==null){d.settled();return}
  const item={name:String(name).slice(0,120),key,text:cache.text,...(text!=null?{pending:text}:{})}
  if(text!=null)d.defer(()=>d.save(item));else d.save(item)
 }
 window.addEventListener('gfem:geometry',()=>queueMicrotask(check))
 get('geoSave').addEventListener('click',()=>{const now=read();if(now&&!now.pending&&now.text==null)d.exported()})
 return d
}
globalThis.GFEMDrafts={elements,geometry}
})()
