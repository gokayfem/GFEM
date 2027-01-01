// Local tools-only MCP bridge. stdout is exclusively newline-framed JSON-RPC.
import {readFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {tools} from './tools.mjs'
const {version:release}=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8'))
const serverInfo={name:'gfem',version:release}
const capabilities={tools:{listChanged:false}}
const current='2026-07-28',previous=['2025-11-25','2025-06-18','2025-03-26','2024-11-05']
const supportedVersions=[current,...previous]
const cache={ttlMs:0,cacheScope:'private'}
const output=msg=>process.stdout.write(JSON.stringify(msg)+'\n')
const calls=new Map()
const catalog=tools.filter(t=>t.name!=='stage_geometry').map(t=>({...t,annotations:{
 readOnlyHint:!['propose','focus','locate'].includes(t.name),destructiveHint:false,
 openWorldHint:false,idempotentHint:true
}}))
const toolError=(code,message)=>({ok:false,code,message})
async function invoke(name,args,signal){
 const origin=process.env.GFEM_AGENT_URL||'http://127.0.0.1:43127'
 const token=process.env.GFEM_MCP_TOKEN
 if(!/^http:\/\/127\.0\.0\.1:[0-9]{1,5}$/.test(origin)||!token)
  return toolError('CONFIG','Configure GFEM_AGENT_URL with an IPv4 loopback port and set GFEM_MCP_TOKEN.')
 try{
  const res=await fetch(origin+'/agent/tool',{method:'POST',redirect:'error',
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
   body:JSON.stringify({name,args}),signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])})
  return await res.json()
 }catch{return toolError('DISCONNECTED','Check the paired GFEM companion. Check status before retrying a proposal.')}
}
async function handle(line){
 let msg
 try{msg=JSON.parse(line)}catch{return output({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})}
 const id=msg?.id??null
 const error=(code,message,data)=>output({jsonrpc:'2.0',id,error:{code,message,data}})
 if(msg?.jsonrpc!=='2.0'||typeof msg.method!=='string')return error(-32600,'Invalid request')
 const {method,params={}}=msg
 if(id===null){
  if(method==='notifications/cancelled')calls.get(params?.requestId)?.abort()
  return
 }
 const version=params?._meta?.['io.modelcontextprotocol/protocolVersion']
 const modern=method==='server/discover'||version===current
 const ok=result=>output({jsonrpc:'2.0',id,result:modern?
  {resultType:'complete',_meta:{'io.modelcontextprotocol/serverInfo':serverInfo},...result}:result})
 if(method==='server/discover')return ok({supportedVersions,capabilities,...cache})
 if(method==='initialize')return ok({protocolVersion:previous.includes(params?.protocolVersion)?params.protocolVersion:previous[0],serverInfo,capabilities})
 if(version&&!supportedVersions.includes(version))return error(-32022,'Unsupported protocol version',{supportedVersions})
 if(method==='ping')return ok({})
 if(method==='tools/list')return ok({tools:catalog,...(modern?cache:{})})
 if(method!=='tools/call')return error(-32601,'Unknown method')
 const name=params?.name,args=params?.arguments??{}
 if(!catalog.some(t=>t.name===name)||typeof args!=='object'||Array.isArray(args)||calls.has(id))
  return error(-32602,'Unknown tool, malformed arguments or duplicate request ID.')
 if(line.length>49152||calls.size>=8)return error(-32602,'Request exceeds local limits.')
 const controller=new AbortController()
 calls.set(id,controller)
 try{
  const result=await invoke(name,args,controller.signal)
  if(!controller.signal.aborted)ok({content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result,isError:!result.ok})
 }finally{calls.delete(id)}
}
const input=createInterface({input:process.stdin,crlfDelay:Infinity})
input.on('line',line=>{if(line.trim())void handle(line)})
input.on('close',()=>{for(const controller of calls.values())controller.abort()})
