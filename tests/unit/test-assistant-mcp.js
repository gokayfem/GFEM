'use strict'
// Drive the stdio MCP bridge against a fake loopback companion.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const http=require('node:http')
const {spawn}=require('node:child_process')
const {createInterface}=require('node:readline')
const root=path.join(__dirname,'../..')
const bridgeFile=path.join(root,'tools/agent/mcp.mjs')
const token='t'.repeat(40)
const children=new Set()

function bridge(env={},file=bridgeFile){
 const base={...process.env}
 delete base.GFEM_MCP_TOKEN;delete base.GFEM_AGENT_URL
 const child=spawn(process.execPath,[file],{env:{...base,...env},stdio:['pipe','pipe','inherit']})
 children.add(child)
 const exited=new Promise(resolve=>child.on('exit',code=>{children.delete(child);resolve(code)}))
 const inbox=[],waiters=[]
 createInterface({input:child.stdout}).on('line',line=>{
  const msg=JSON.parse(line)
  assert.equal(msg.jsonrpc,'2.0')
  const waiter=waiters.shift()
  if(waiter)waiter(msg);else inbox.push(msg)
 })
 const next=()=>inbox.length?Promise.resolve(inbox.shift()):new Promise(resolve=>waiters.push(resolve))
 const raw=line=>child.stdin.write(line+'\n')
 let id=0
 const send=(method,params)=>{raw(JSON.stringify({jsonrpc:'2.0',id:++id,method,params}));return id}
 const rpc=async(method,params)=>{
  const sent=send(method,params),msg=await next()
  assert.equal(msg.id,sent)
  return msg
 }
 return {raw,send,rpc,next,inbox,exited,end(){child.stdin.end();return exited}}
}
const until=async check=>{
 for(let i=0;i<500;i++){if(check())return;await new Promise(r=>setTimeout(r,10))}
 throw Error('Timed out waiting for the bridge')
}

async function test(){
 const {tools}=await import('../../tools/agent/tools.mjs')
 const version=require('../../package.json').version
 const seen=[],held=new Map()
 let closed=0
 const server=http.createServer((req,res)=>{
  let body=''
  req.on('data',chunk=>body+=chunk)
  req.on('end',()=>{
   const call={path:req.url,auth:req.headers.authorization,origin:req.headers.origin,...JSON.parse(body)}
   seen.push(call)
   const reply=result=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result))}
   if(call.name==='request_compute')return reply({ok:false,code:'COMPUTE_DISABLED',message:'No.'})
   if(call.name==='review_status'){held.set(call.args.proposalId,reply);res.on('close',()=>closed++);return}
   reply({ok:true,echo:call.name})
  })
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const url='http://127.0.0.1:'+server.address().port
 const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'gfem-mcp-test-'))
 try{
  const b=bridge({GFEM_AGENT_URL:url,GFEM_MCP_TOKEN:token})

  // Framing and JSON-RPC errors.
  b.raw('{oops')
  assert.deepEqual(await b.next(),{jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})
  b.raw(JSON.stringify({id:7,method:'ping'}))
  assert.equal((await b.next()).error.code,-32600)
  assert.equal((await b.rpc('resources/list')).error.code,-32601)
  // Notifications get no reply, so the next line answers the ping.
  b.raw(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'}))
  assert.deepEqual((await b.rpc('ping')).result,{})

  // Legacy negotiation reports the repository version.
  const init=(await b.rpc('initialize',{protocolVersion:'2025-06-18'})).result
  assert.equal(init.protocolVersion,'2025-06-18')
  assert.deepEqual(init.serverInfo,{name:'gfem',version})
  assert.deepEqual(init.capabilities,{tools:{listChanged:false}})
  assert.equal((await b.rpc('initialize',{protocolVersion:'1999-01-01'})).result.protocolVersion,'2025-11-25')

  // Modern discovery.
  const found=(await b.rpc('server/discover')).result
  assert.equal(found.resultType,'complete')
  assert.deepEqual(found._meta['io.modelcontextprotocol/serverInfo'],{name:'gfem',version})
  assert(found.supportedVersions.includes('2026-07-28'))
  const meta=v=>({_meta:{'io.modelcontextprotocol/protocolVersion':v}})
  const modern=(await b.rpc('tools/list',meta('2026-07-28'))).result
  assert.equal(modern.cacheScope,'private')
  assert.equal(modern.ttlMs,0)
  assert.equal((await b.rpc('tools/list',meta('1999-01-01'))).error.code,-32022)

  // Only advertised tools are forwarded.
  const catalog=(await b.rpc('tools/list')).result.tools
  assert.deepEqual(catalog.map(t=>t.name),tools.map(t=>t.name).filter(n=>n!=='stage_geometry'))
  assert.equal(catalog.find(t=>t.name==='propose').annotations.readOnlyHint,false)
  assert.equal(catalog.find(t=>t.name==='inspect').annotations.readOnlyHint,true)
  for(const params of [{name:'stage_geometry',arguments:{recipe:{kind:'sphere',radius:5}}},
   {name:'shell',arguments:{}},{name:'inspect',arguments:[]},{name:'inspect',arguments:'x'}])
   assert.equal((await b.rpc('tools/call',params)).error.code,-32602)
  assert.equal((await b.rpc('tools/call',{name:'find_material',arguments:{query:'x'.repeat(50000)}})).error.code,-32602)
  assert.equal(seen.length,0)

  const ok=(await b.rpc('tools/call',{name:'describe'})).result
  assert.deepEqual(ok.structuredContent,{ok:true,echo:'describe'})
  assert.deepEqual(JSON.parse(ok.content[0].text),ok.structuredContent)
  assert.equal(ok.isError,false)
  assert.deepEqual(seen[0],{path:'/agent/tool',auth:'Bearer '+token,origin:undefined,name:'describe',args:{}})
  assert.equal((await b.rpc('tools/call',{name:'request_compute',arguments:{}})).result.isError,true)

  // Duplicate IDs, concurrency limit and cancellation.
  const slow={name:'review_status',arguments:{proposalId:'p'}}
  const ids=Array.from({length:8},(_,i)=>b.send('tools/call',{...slow,arguments:{proposalId:'p'+i}}))
  await until(()=>held.size===8)
  b.raw(JSON.stringify({jsonrpc:'2.0',id:ids[0],method:'tools/call',params:slow}))
  assert.equal((await b.next()).error.code,-32602)
  assert.equal((await b.rpc('tools/call',slow)).error.code,-32602)
  b.raw(JSON.stringify({jsonrpc:'2.0',method:'notifications/cancelled',params:{requestId:ids[0]}}))
  await until(()=>closed===1)
  held.get('p1')({ok:true,status:'pending'})
  const done=await b.next()
  assert.equal(done.id,ids[1])
  assert.equal(done.result.structuredContent.status,'pending')
  // Closing stdin abandons the remaining calls.
  assert.equal(await b.end(),0)
  await until(()=>closed===8)

  // Configuration is limited to IPv4 loopback with a token.
  for(const env of [{GFEM_AGENT_URL:url},{GFEM_AGENT_URL:'http://example.com:80',GFEM_MCP_TOKEN:token},
   {GFEM_AGENT_URL:url.replace('127.0.0.1','localhost'),GFEM_MCP_TOKEN:token}]){
   const c=bridge(env)
   assert.equal((await c.rpc('tools/call',{name:'describe'})).result.structuredContent.code,'CONFIG')
   await c.end()
  }

  // The version follows package.json in a relocated checkout.
  fs.mkdirSync(path.join(scratch,'tools/agent'),{recursive:true})
  for(const f of ['mcp.mjs','tools.mjs'])fs.copyFileSync(path.join(root,'tools/agent',f),path.join(scratch,'tools/agent',f))
  fs.writeFileSync(path.join(scratch,'package.json'),JSON.stringify({version:'9.8.7'}))
  const moved=bridge({},path.join(scratch,'tools/agent/mcp.mjs'))
  assert.equal((await moved.rpc('initialize',{})).result.serverInfo.version,'9.8.7')
  await moved.end()

  server.closeAllConnections()
  await new Promise(resolve=>server.close(resolve))
  const gone=bridge({GFEM_AGENT_URL:url,GFEM_MCP_TOKEN:token})
  assert.equal((await gone.rpc('tools/call',{name:'describe'})).result.structuredContent.code,'DISCONNECTED')
  await gone.end()
  console.log('Assistant MCP bridge passed')
 }finally{
  for(const child of children)child.kill()
  server.closeAllConnections();server.close()
  fs.rmSync(scratch,{recursive:true,force:true})
 }
}
const guard=setTimeout(()=>{console.error('MCP bridge test timed out');process.exit(1)},30000)
test().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>clearTimeout(guard))
