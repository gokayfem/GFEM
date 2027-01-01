;(()=>{
'use strict'
function create({onState,onEvent,onCall}){
 const match=location.protocol==='http:'&&location.hostname==='127.0.0.1'&&/^#assistant=([a-f0-9]{64})$/.exec(location.hash)
 const key=match?.[1]
 if(key)window.history.replaceState(null,'',location.pathname+location.search)
 let socket=null,ready=false,external=false
 function write(msg){
  if(!ready||socket?.readyState!==WebSocket.OPEN)throw Error('Connect the local companion first.')
  socket.send(JSON.stringify(msg))
 }
 function disconnect(){
  const ws=socket
  socket=null;ready=external=false
  ws?.close()
  onState('disconnected')
 }
 function connect(){
  if(!key||socket)return
  const ws=socket=new WebSocket('ws://'+location.host+'/agent/ws',key)
  onState('connecting')
  ws.onclose=()=>{
   if(socket!==ws)return
   socket=null;ready=external=false
   onState('disconnected','Connection closed. Use the companion’s current private link in one window.')
  }
  ws.onmessage=async({data})=>{
   if(socket!==ws)return
   let msg
   try{msg=JSON.parse(data)}catch{ws.close();return}
   if(!msg)return
   if(msg.type==='ready'){
    ready=true;onState('connected');onEvent(msg)
   }else if(ready&&msg.type==='call'){
    const {id,name,args,source,turnId}=msg
    let result
    if(!(source==='omp'||source==='mcp'&&external))
     result={ok:false,code:'ACCESS_DENIED',message:'Access disabled.'}
    else try{
     result=await onCall(name,args,{source,turnId})
     if(JSON.stringify(result).length>48000)result={ok:false,code:'LIMIT',message:'Narrow the query to a specific item.'}
    }catch{result={ok:false,code:'REQUEST_FAILED',message:'GFEM could not complete the request.'}}
    if(socket===ws&&ws.readyState===WebSocket.OPEN)write({type:'reply',id,result})
   }else if(ready&&['model','delta','done','error'].includes(msg.type))onEvent(msg)
  }
 }
 return {available:!!key,connect,disconnect,
  prompt({turnId,text,context,images,model}){write({type:'prompt',turnId,text,context,images,model})},
  abort(){if(ready)write({type:'abort'})},
  allowExternal(enabled){external=enabled===true;write({type:'external',enabled:external})}
 }
}
globalThis.GFEMAgentConnection={create}
})()
