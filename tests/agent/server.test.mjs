import {afterEach,beforeEach,expect,spyOn,test} from 'bun:test'
import {existsSync,mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {startCompanion} from '../../tools/agent/companion.mjs'
import {client,stubFactory,until} from './stub-session.mjs'

const token='m'.repeat(40)
let running,logged,quiet
beforeEach(()=>{running=[];logged=[];quiet=spyOn(console,'error').mockImplementation((...a)=>{logged.push(a.join(' '))})})
afterEach(async()=>{for(const c of running)await c.close();quiet.mockRestore()})

function launch({stub={},...options}={}){
 const factory=stubFactory(stub)
 const companion=startCompanion({port:0,html:'<p>workbench</p>',createAssistant:factory.createAssistant,...options})
 running.push(companion)
 return {...companion,sessions:factory.sessions}
}
async function pair(companion){
 const c=client(companion)
 expect((await c.next()).type).toBe('ready')
 c.model=await c.next()
 return c
}
const tool=(companion,body,{auth='Bearer '+token,...headers}={})=>fetch(companion.origin+'/agent/tool',{
 method:'POST',headers:{authorization:auth,...headers},body:typeof body==='string'?body:JSON.stringify(body)})
const describe={name:'describe',args:{}}
const gate=()=>{let open;const promise=new Promise(r=>{open=r});return {promise,open}}
// HTTP messages travel separately from WebSocket messages, so poll for the effect.
async function enable(c,companion){
 c.send({type:'external',enabled:true})
 for(let i=0;i<100;i++){
  const r=await (await tool(companion,describe)).json()
  if(r.code!=='DISCONNECTED')return r
  await Bun.sleep(10)
 }
 throw Error('MCP was not enabled')
}

test('serves the workbench on loopback with protective headers',async()=>{
 const s=launch()
 expect(s.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#assistant=[a-f0-9]{64}$/)
 const res=await fetch(s.origin+'/')
 expect(await res.text()).toBe('<p>workbench</p>')
 expect(res.headers.get('x-frame-options')).toBe('DENY')
 expect(res.headers.get('cache-control')).toBe('no-store')
 expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
 expect((await fetch(s.origin+'/',{headers:{host:'evil.test'}})).status).toBe(403)
 expect((await fetch(s.origin+'/other')).status).toBe(404)
})

test('rejects invalid configuration',()=>{
 expect(()=>startCompanion({port:80,html:''})).toThrow('GFEM_AGENT_PORT')
 expect(()=>startCompanion({port:0,html:'',externalKey:'short'})).toThrow('GFEM_MCP_TOKEN')
})

test('pairing requires the exact origin and key and admits one window',async()=>{
 const s=launch()
 for(const bad of [{origin:'http://evil.test'},{origin:'null'},{origin:s.origin.replace('127.0.0.1','localhost')},
  {key:'0'.repeat(64)},{key:'short'}])
  expect(await client(s,bad).opened).toBe(false)
 const key=s.url.split('=')[1]
 expect((await fetch(s.origin+'/agent/ws',{headers:{'sec-websocket-protocol':key}})).status).toBe(403)
 expect(s.sessions.length).toBe(0)
 const c=await pair(s)
 expect(await client(s).opened).toBe(false)
 c.ws.send('{broken')
 expect(await c.closed).toBe(1003)
 await pair(s)
})

test('MCP is off without a configured token',async()=>{
 const s=launch()
 const c=client(s)
 expect(await c.next()).toEqual({type:'ready',mcpAvailable:false})
 c.send({type:'external',enabled:true})
 for(const auth of ['Bearer ','Bearer '+token]){
  const res=await tool(s,describe,{auth})
  expect(res.status).toBe(403)
  expect((await res.json()).code).toBe('ACCESS_DENIED')
 }
 expect(c.calls.length).toBe(0)
})

test('MCP needs the token, no browser origin and the user opt-in',async()=>{
 const s=launch({externalKey:token})
 expect((await (await tool(s,describe)).json()).code).toBe('DISCONNECTED')
 const c=client(s)
 expect(await c.next()).toEqual({type:'ready',mcpAvailable:true})
 expect((await tool(s,describe,{auth:'Bearer '+'x'.repeat(40)})).status).toBe(403)
 expect((await tool(s,describe,{auth:''})).status).toBe(403)
 expect((await tool(s,describe,{origin:s.origin})).status).toBe(403)
 expect((await tool(s,'{')).status).toBe(400)
 expect((await (await tool(s,describe)).json()).code).toBe('DISCONNECTED')
 c.send({type:'external',enabled:'true'})
 expect((await (await tool(s,describe)).json()).code).toBe('DISCONNECTED')
 expect(await enable(c,s)).toEqual({ok:true})
 expect(c.calls[0]).toMatchObject({source:'mcp',name:'describe'})
 for(const bad of [{name:'shell',args:{}},{name:'describe',args:{x:1}},
  {name:'stage_geometry',args:{recipe:{kind:'sphere',radius:5}}}])
  expect((await (await tool(s,bad)).json()).code).toBe('INVALID_TOOL')
 // Revoking access cancels a pending call.
 c.onCall=()=>null
 const pending=tool(s,describe)
 await until(()=>c.calls.length===2)
 c.send({type:'external',enabled:false})
 expect((await (await pending).json()).code).toBe('CANCELLED')
 expect((await (await tool(s,describe)).json()).code).toBe('DISCONNECTED')
})

test('the model is disclosed at connect and must be confirmed',async()=>{
 const g=gate()
 const s=launch({stub:{gate:g.promise}})
 const c=client(s)
 await c.next()
 c.prompt('early')
 expect(await c.next()).toMatchObject({type:'error',rejected:true})
 g.open()
 expect(await c.next()).toEqual({type:'model',provider:'stub',model:'echo-1',images:false})
 c.prompt('unconfirmed',{model:undefined})
 expect(await c.next()).toMatchObject({type:'error',rejected:true})
 c.prompt('other',{model:'stub/other'})
 expect(await c.next()).toMatchObject({type:'error',rejected:true})
 expect(s.sessions[0].prompts.length).toBe(0)
 c.prompt('hello',{turnId:'t1'})
 expect(await c.next()).toEqual({type:'delta',text:'echo: hello',turnId:'t1'})
 expect(await c.next()).toEqual({type:'done',turnId:'t1'})
})

test('invalid prompts are rejected before reaching the model',async()=>{
 const s=launch()
 const c=await pair(s)
 const jpeg={type:'image',mimeType:'image/jpeg',data:'/9j/AAAA'}
 for(const [text,extra] of [['  ',{}],['x'.repeat(8001),{}],['ok',{turnId:5}],['ok',{turnId:''}],
  ['ok',{images:[{...jpeg,mimeType:'image/png'}]}],['ok',{images:[jpeg,jpeg,jpeg,jpeg]}],['ok',{images:[jpeg]}]]){
  c.prompt(text,extra)
  expect(await c.next()).toMatchObject({type:'error',rejected:true})
 }
 expect(s.sessions[0].prompts.length).toBe(0)
 const v=await pair(launch({stub:{images:true}}))
 v.prompt('look',{images:[{...jpeg,extra:1}]})
 expect((await v.next()).type).toBe('delta')
})

test('tool calls are validated and bound to the active turn',async()=>{
 const s=launch()
 const c=await pair(s)
 expect((await s.sessions[0].invoke('describe',{})).code).toBe('CANCELLED')
 c.prompt('call describe',{turnId:'t1'})
 expect(JSON.parse((await c.next()).text)).toEqual({ok:true})
 expect(c.calls[0]).toMatchObject({source:'omp',name:'describe',turnId:'t1'})
 await c.next()
 c.prompt('call apply')
 expect(JSON.parse((await c.next()).text).code).toBe('INVALID_TOOL')
 await c.next()
 c.prompt('call stage_geometry {"recipe":{"kind":"sphere","radius":5}}')
 expect(JSON.parse((await c.next()).text)).toEqual({ok:true})
})

test('stop holds the turn until the session settles',async()=>{
 const g=gate()
 const s=launch({stub:{abortGate:g.promise}})
 const c=await pair(s)
 c.prompt('hang',{turnId:'a'})
 await until(()=>s.sessions[0].prompts.length===1)
 c.send({type:'abort'})
 await until(()=>s.sessions[0].aborts===1)
 s.sessions[0].emit({type:'delta',text:'late'})
 expect((await s.sessions[0].invoke('describe',{})).code).toBe('CANCELLED')
 c.prompt('next',{turnId:'b'})
 expect(await c.next()).toMatchObject({type:'error',turnId:'b',rejected:true})
 g.open()
 expect(await c.next()).toEqual({type:'done',turnId:'a'})
 c.prompt('next',{turnId:'c'})
 expect((await c.next()).text).toBe('echo: next')
})

test('a session that ignores stop is disconnected',async()=>{
 const s=launch({limits:{stopMs:50}})
 const c=await pair(s)
 c.prompt('stuck')
 c.send({type:'abort'})
 expect((await c.next()).text).toContain('did not stop')
 expect(await c.closed).toBe(1011)
 await until(()=>!existsSync(s.sessions[0].cwd))
})

test('turns are capped by duration and tool calls',async()=>{
 const s=launch({limits:{turnMs:100,toolCalls:3}})
 const c=await pair(s)
 c.prompt('hang')
 const slow=await c.next()
 expect(slow.type).toBe('error')
 expect(slow.text).toContain('limit for one turn')
 expect(s.sessions[0].aborts).toBe(1)
 c.prompt('loop')
 expect((await c.next()).text).toContain('limit of 3 tool calls')
 expect(c.calls.length).toBe(3)
 expect(s.sessions[0].results.at(-1).code).toBe('LIMIT')
 // The budget resets for the next turn.
 c.prompt('call describe')
 expect(JSON.parse((await c.next()).text)).toEqual({ok:true})
})

test('startup failures map to distinct fixed messages',async()=>{
 const cases=[
  [Object.assign(Error("Cannot find package '@oh-my-pi/pi-coding-agent' from /home/user"),{code:'ERR_MODULE_NOT_FOUND'}),'bun install'],
  [Object.assign(Error('x'),{code:'MODEL_UNAVAILABLE'}),'GFEM_OMP_MODEL'],
  [Object.assign(Error('x'),{code:'NO_MODEL'}),'no signed-in provider'],
  [Object.assign(Error('x'),{code:'NO_CREDENTIALS'}),'no sign-in'],
  [Error('Usage depleted for a/b; reserve policy is fail-closed.'),'usage limit'],
  [Error('secret-key sk-123 in /home/user'),'could not start']
 ]
 const texts=new Set()
 for(const [error,expected] of cases){
  const s=launch({stub:{error},externalKey:token})
  const c=await pair(s)
  expect(c.model.error).toContain(expected)
  texts.add(c.model.error)
  await until(()=>!existsSync(s.sessions[0].cwd))
  c.prompt('hello')
  expect(await c.next()).toMatchObject({type:'error',rejected:true,text:c.model.error})
  // External MCP does not depend on an OMP model.
  expect(await enable(c,s)).toEqual({ok:true})
 }
 expect(texts.size).toBe(cases.length)
 expect(logged.join('\n')).toContain('MODEL_UNAVAILABLE')
 expect(logged.join('\n')).not.toMatch(/sk-123|\/home\/user/)
})

test('prompt failures hide provider details',async()=>{
 const c=await pair(launch())
 c.prompt('fail')
 const e=await c.next()
 expect(e.text).toContain('could not finish')
 expect(e.rejected).toBeUndefined()
 c.prompt('auth')
 expect((await c.next()).text).toContain('no sign-in')
 expect(logged.join('\n')).not.toContain('sk-123')
})

test('temporary folders are removed on close and shutdown',async()=>{
 const s=launch()
 const c=await pair(s)
 const first=s.sessions[0]
 expect(existsSync(first.cwd)).toBe(true)
 c.ws.close()
 await until(()=>!existsSync(first.cwd))
 expect(first.disposed).toBe(true)
 await pair(s)
 await s.close()
 expect(s.sessions[1].disposed).toBe(true)
 expect(existsSync(s.sessions[1].cwd)).toBe(false)
})

test('a session that finishes starting late is disposed',async()=>{
 for(const timeout of [false,true]){
  const g=gate()
  const s=launch({stub:{gate:g.promise},limits:{startupMs:timeout?30:5000,closeMs:30}})
  const c=client(s)
  await c.next()
  await until(()=>s.sessions.length===1)
  if(timeout)expect((await c.next()).error).toContain('too long')
  else c.ws.close()
  await until(()=>!existsSync(s.sessions[0].cwd))
  g.open()
  await until(()=>s.sessions[0].disposed)
  expect(existsSync(s.sessions[0].cwd)).toBe(false)
 }
})

test.skipIf(process.platform==='win32')('termination signals remove temporary folders',async()=>{
 for(const signal of ['SIGINT','SIGTERM']){
  const dir=mkdtempSync(join(tmpdir(),'gfem-agent-test-'))
  const child=Bun.spawn([process.execPath,fileURLToPath(new URL('./stub-server.mjs',import.meta.url))],
   {env:{...process.env,TMPDIR:dir},stdout:'pipe',stderr:'inherit'})
  try{
   const {value}=await child.stdout.getReader().read()
   const url=new TextDecoder().decode(value).trim()
   await pair({url,origin:new URL(url).origin})
   expect(readdirSync(dir).some(n=>n.startsWith('gfem-omp-'))).toBe(true)
   child.kill(signal)
   expect(await child.exited).toBe(0)
   expect(readdirSync(dir).filter(n=>n.startsWith('gfem-omp-'))).toEqual([])
  }finally{child.kill('SIGKILL');rmSync(dir,{recursive:true,force:true})}
 }
})

test('the production entry cannot select a stub session',()=>{
 const read=f=>readFileSync(new URL('../../tools/agent/'+f,import.meta.url),'utf8')
 const entry=read('server.mjs')
 expect(entry).toContain("startCompanion({port, externalKey, html:build()})")
 expect(entry).not.toContain('createAssistant')
 expect(read('companion.mjs')).not.toMatch(/process\.env|tests\//)
})
