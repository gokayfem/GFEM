// Injectable stand-in for the OMP session. Production code never imports this file.
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'

export function stubFactory(options={}){
 const sessions=[]
 const createAssistant=async({cwd,tools,invoke,emit})=>{
  writeFileSync(join(cwd,'scratch'),'x')
  const s={cwd,tools,invoke,emit,prompts:[],aborts:0,disposed:false}
  sessions.push(s)
  if(options.gate)await options.gate
  if(options.error)throw options.error
  let release
  return {
   provider:'stub',model:options.model??'echo-1',supportsImages:!!options.images,
   async prompt(text,context,images){
    s.prompts.push({text,context,images})
    if(text==='fail')throw Error('secret-key sk-123 in /home/user')
    if(text==='auth')throw Error('No API key found for stub.\n\nUse /login')
    if(text==='hang')return new Promise(resolve=>{release=resolve})
    if(text==='stuck')return new Promise(()=>{})
    if(text.startsWith('call ')){
     const [,name,args='{}']=text.split(' ')
     emit({type:'delta',text:JSON.stringify(await invoke(name,JSON.parse(args)))})
     return
    }
    if(text==='loop'){
     s.results=[]
     for(let i=0;i<100;i++){
      const r=await invoke('describe',{})
      s.results.push(r)
      if(!r.ok)break
     }
     return
    }
    emit({type:'delta',text:'echo: '+text})
   },
   async abort(){s.aborts++;if(release){await options.abortGate;release()}},
   async dispose(){s.disposed=true}
  }
 }
 return {sessions,createAssistant}
}

export function client(companion,{origin=companion.origin,key}={}){
 key??=companion.url.split('#assistant=')[1]
 const ws=new WebSocket(companion.origin.replace('http','ws')+'/agent/ws',{protocols:[key],headers:{origin}})
 const inbox=[],waiters=[]
 const c={ws,inbox,onCall:()=>({ok:true}),calls:[]}
 c.opened=new Promise(resolve=>{ws.onopen=()=>resolve(true);ws.onerror=()=>resolve(false);ws.addEventListener('close',()=>resolve(false))})
 c.closed=new Promise(resolve=>ws.addEventListener('close',e=>resolve(e.code)))
 c.send=msg=>ws.send(JSON.stringify(msg))
 ws.onmessage=async({data})=>{
  const msg=JSON.parse(data)
  if(msg.type==='call'){
   c.calls.push(msg)
   const result=await c.onCall(msg)
   if(result)c.send({type:'reply',id:msg.id,result})
   return
  }
  const w=waiters.shift()
  if(w)w(msg);else inbox.push(msg)
 }
 c.next=()=>inbox.length?Promise.resolve(inbox.shift()):new Promise(resolve=>waiters.push(resolve))
 c.prompt=(text,extra={})=>c.send({type:'prompt',turnId:crypto.randomUUID(),text,context:{workspace:'project'},model:'stub/echo-1',...extra})
 return c
}

export async function until(check,ms=5000){
 const end=Date.now()+ms
 while(!check()){
  if(Date.now()>end)throw Error('Timed out')
  await Bun.sleep(10)
 }
}
