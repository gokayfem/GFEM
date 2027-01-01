// Browser persistence shared by Project, Elements and Geometry.
// localStorage stays the synchronous path. Values that exceed its quota move
// to IndexedDB and leave a short marker under the same key, so comparing the
// stored value still detects writes from another tab.
;(()=>{
'use strict'
const MARK='gfem-idb:'
const conflict=()=>Object.assign(Error('Saved data changed in another window.'),{conflict:true})
const token=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10)
const marked=value=>typeof value==='string'&&value.startsWith(MARK)&&value.length<64

function indexed(factory,name='gfem-storage'){
 let opening,handle
 function open(){
  return opening??=new Promise((resolve,reject)=>{
   let timer,late=false
   const fail=e=>{clearTimeout(timer);opening=handle=null;late=true;reject(e||Error('IndexedDB is unavailable.'))}
   try{
    if(!factory)return fail()
    const request=factory.open(name,1)
    timer=setTimeout(()=>fail(Error('IndexedDB did not respond.')),8000)
    request.onupgradeneeded=()=>request.result.createObjectStore('kv')
    request.onerror=()=>fail(request.error)
    request.onblocked=()=>fail(Error('IndexedDB is blocked by another tab.'))
    request.onsuccess=()=>{
     clearTimeout(timer)
     if(late)return request.result.close()
     handle=request.result
     handle.onversionchange=handle.onclose=()=>{handle?.close();opening=handle=null}
     resolve(handle)
    }
   }catch(e){fail(e)}
  })
 }
 // Issue the request in the same turn when the connection is already open.
 function run(mode,work){
  const start=db=>new Promise((resolve,reject)=>{
   let out,error
   const tx=db.transaction('kv',mode)
   tx.oncomplete=()=>resolve(out)
   tx.onabort=tx.onerror=()=>reject(error||tx.error||Error('IndexedDB request failed.'))
   const store=tx.objectStore('kv')
   work(store,v=>{out=v},e=>{error=e;tx.abort()})
   if(mode==='readwrite'&&work.now)tx.commit?.()
  })
  if(handle){try{return start(handle)}catch{handle=opening=null}}
  return open().then(start)
 }
 const now=fn=>Object.assign(fn,{now:true})
 return {
  open,
  get:key=>run('readonly',(s,done)=>{const r=s.get(key);r.onsuccess=()=>done(r.result)}),
  put:(key,value)=>run('readwrite',now(s=>s.put(value,key))),
  remove:key=>run('readwrite',now(s=>s.delete(key))),
  // Compare and swap inside one transaction.
  swap:(key,expected,value)=>run('readwrite',(s,done,abort)=>{
   const r=s.get(key)
   r.onsuccess=()=>{
    if((r.result?.token??null)!==expected)return abort(conflict())
    s.put(value,key)
   }
  })
 }
}

// One autosave slot. `read` returns the raw localStorage value.
function slot({key,local,db,read=k=>local().getItem(k),limit=Infinity,guard=true}){
 let known=null,direct=false,busy=null,queued=null
 const raw=()=>read(key)
 const id=value=>marked(value)?value.slice(MARK.length):null
 const check=()=>{if(guard&&!direct&&raw()!==known)throw conflict()}
 function stale(){
  if(direct)return false
  try{return raw()!==known}catch{return false}
 }
 // Returns {text} synchronously, or {pending:Promise<text>}.
 function load(){
  try{known=raw()}catch{direct=true;known=null}
  if(!direct&&!marked(known))return {text:known}
  const wanted=id(known)
  const pending=db.get(key).then(record=>{
   if(direct){known=record?MARK+record.token:null;return record?.text??null}
   const hit=[record,record?.prior].find(r=>r?.token===wanted)
   if(!hit)throw Object.assign(Error('The saved copy is missing from browser storage.'),{missing:true})
   return hit.text
  })
  return {pending}
 }
 function drop(previous){
  if(marked(previous))db.remove(key).catch(()=>{})
 }
 function inline(text){
  if(direct||text.length>limit)return false
  try{local().setItem(key,text)}catch{return false}
  const previous=known
  known=text;drop(previous)
  return true
 }
 async function spill(text){
  const next=token(),previous=id(known)
  if(direct){
   await db.swap(key,guard?previous:((await db.get(key))?.token??null),{token:next,text})
   known=MARK+next;return
  }
  // Keep the committed copy until the marker points at the new one.
  let prior
  if(previous){
   const record=await db.get(key)
   const hit=[record,record?.prior].find(r=>r?.token===previous)
   if(hit)prior={token:hit.token,text:hit.text}
  }
  check()
  await db.put(key,{token:next,text,...(prior?{prior}:{})})
  check()
  try{local().setItem(key,MARK+next)}catch(e){
   if(prior)await db.put(key,prior).catch(()=>{})
   else await db.remove(key).catch(()=>{})
   throw e
  }
  known=MARK+next
  if(prior)db.swap(key,next,{token:next,text}).catch(()=>{})
 }
 function erase(){
  const previous=known
  if(direct||marked(previous))db.remove(key).catch(()=>{})
  if(!direct)try{local().removeItem(key)}catch{}
  known=null
 }
 // Returns true when stored synchronously, otherwise a promise.
 // Later writes during a spill replace each other and run in order.
 function write(text){
  if(busy){queued={text};return busy}
  if(text===null){erase();return true}
  check()
  if(inline(text))return true
  busy=(async()=>{
   try{
    let value=text
    for(;;){
     queued=null
     if(value===null)erase()
     else{check();if(!inline(value))await spill(value)}
     if(!queued)return true
     value=queued.text
    }
   }finally{busy=queued=null}
  })()
  return busy
 }
 const clear=()=>write(null)
 return {load,write,clear,stale,get busy(){return !!busy},get direct(){return direct},get raw(){return known}}
}

// Shared unload guard. The listener exists only while some work is unsaved.
function guard(target){
 const owners=new Set()
 const warn=e=>{e.preventDefault();e.returnValue=''}
 return (owner,unsaved)=>{
  const before=owners.size
  if(unsaved)owners.add(owner);else owners.delete(owner)
  if(!before&&owners.size)target.addEventListener('beforeunload',warn)
  if(before&&!owners.size)target.removeEventListener('beforeunload',warn)
 }
}

const api={indexed,slot,guard,marked}
if(typeof module!=='undefined')module.exports=api
else{
 let factory
 try{factory=globalThis.indexedDB}catch{}
 const db=indexed(factory)
 globalThis.GFEMStorage={...api,db,unsaved:guard(window),
  slot:options=>slot({local:()=>localStorage,db,read:k=>GFEMProject.storedValue(localStorage,k),...options})}
}
})()
