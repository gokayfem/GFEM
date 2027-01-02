import {afterEach,beforeEach,expect,spyOn,test} from 'bun:test'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createAssistant} from '../../tools/agent/omp.mjs'
import {tools} from '../../tools/agent/tools.mjs'

const saved=process.env.GFEM_OMP_MODEL
const savedThinking=process.env.GFEM_OMP_THINKING
beforeEach(()=>{delete process.env.GFEM_OMP_THINKING})
afterEach(()=>{
 if(savedThinking===undefined)delete process.env.GFEM_OMP_THINKING
 else process.env.GFEM_OMP_THINKING=savedThinking
})
let quiet
beforeEach(()=>{delete process.env.GFEM_OMP_MODEL;quiet=spyOn(console,'log').mockImplementation(()=>{})})
afterEach(()=>{quiet.mockRestore();if(saved===undefined)delete process.env.GFEM_OMP_MODEL;else process.env.GFEM_OMP_MODEL=saved})

function fakeSdk({model={provider:'acme',id:'m1',input:['text','image']},auth=true}={}){
 const f={prompts:[],aborts:0,disposed:0,unsubscribed:0}
 f.session={model,modelRegistry:{hasConfiguredAuth:()=>auth},
  subscribe(fn){f.emit=fn;return ()=>f.unsubscribed++},
  async prompt(text,options){f.prompts.push({text,options});f.during?.()},
  async waitForRunEnd(){f.waited=true},
  async abort(){f.aborts++},async dispose(){f.disposed++}}
 f.sdk={createAgentSession:async o=>{f.options=o;return {session:f.session}},
  Settings:{isolated:o=>({isolated:o})},SessionManager:{inMemory:()=>({memory:true})}}
 f.calls=[];f.events=[]
 f.start=()=>createAssistant({tools,cwd:'/tmp/x',sdk:f.sdk,emit:e=>f.events.push(e),
  invoke:async(name,args)=>{f.calls.push([name,args]);return {ok:name!=='request_compute'}}})
 return f
}

test('the OMP session is restricted to GFEM tools',async()=>{
 const f=fakeSdk()
 await f.start()
 const o=f.options
 const names=tools.map(t=>t.name==='propose'?'gfem_propose':t.name)
 expect(o.toolNames).toEqual(names)
 expect(o.customTools.map(t=>t.name)).toEqual(names)
 expect(o).toMatchObject({cwd:'/tmp/x',settings:{isolated:{}},sessionManager:{memory:true},
  restrictToolNames:true,allowRestrictedCustomTools:true,allowRestrictedExtensionTools:false,
  enableMCP:false,enableLsp:false,enableIrc:false,noContextFiles:true,disableExtensionDiscovery:true,
  skills:[],rules:[],promptTemplates:[],slashCommands:[],extensions:[],hasUI:false,interactivePrompts:false,
  allowSessionModelFallback:false,disableModelFallback:true,disableServerSideFallback:true})
 expect(o.modelPattern).toBeUndefined()
 const byName=n=>o.customTools.find(t=>t.name===n)
 const ok=await byName('gfem_propose').execute('1',{a:1})
 expect(f.calls).toEqual([['propose',{a:1}]])
 expect(ok.isError).toBe(false)
 expect((await byName('request_compute').execute('2',{})).isError).toBe(true)
})

test('the selected model is reported and pinned',async()=>{
 process.env.GFEM_OMP_MODEL=' acme/m1 '
 const f=fakeSdk()
 const a=await f.start()
 expect(f.options.modelPattern).toBe('acme/m1')
 expect(a).toMatchObject({provider:'acme',model:'m1',supportsImages:true})
 f.options.assertDispatchModel({provider:'acme',id:'m1'})
 expect(()=>f.options.assertDispatchModel({provider:'other',id:'m1'})).toThrow()
 f.session.model={provider:'other',id:'m1',input:['text']}
 await expect(a.prompt('hi',{})).rejects.toMatchObject({code:'MODEL_CHANGED'})
 expect(f.prompts.length).toBe(0)
})

test('an explicit OMP reasoning level must take effect',async()=>{
 const a=fakeSdk()
 await a.start()
 expect(a.options.thinkingLevel).toBeUndefined()
 process.env.GFEM_OMP_THINKING=' xhigh '
 const b=fakeSdk()
 b.session.thinkingLevel='xhigh'
 const assistant=await b.start()
 expect(b.options.thinkingLevel).toBe('xhigh')
 b.session.thinkingLevel='high'
 await expect(assistant.prompt('hi',{})).rejects.toMatchObject({code:'THINKING_LEVEL'})
 expect(b.prompts.length).toBe(0)
 const c=fakeSdk()
 c.session.thinkingLevel='high'
 await expect(c.start()).rejects.toMatchObject({code:'THINKING_LEVEL'})
 expect(c.disposed).toBe(1)
 process.env.GFEM_OMP_THINKING='unknown'
 await expect(fakeSdk().start()).rejects.toMatchObject({code:'THINKING_LEVEL'})
})

test('model selection failures carry distinct codes',async()=>{
 const none=fakeSdk({model:null})
 await expect(none.start()).rejects.toMatchObject({code:'NO_MODEL'})
 expect(none.disposed).toBe(1)
 const locked=fakeSdk({auth:false})
 await expect(locked.start()).rejects.toMatchObject({code:'NO_CREDENTIALS'})
 expect(locked.disposed).toBe(1)
 process.env.GFEM_OMP_MODEL='acme/other'
 for(const f of [fakeSdk(),fakeSdk({model:null})]){
  await expect(f.start()).rejects.toMatchObject({code:'MODEL_UNAVAILABLE'})
  expect(f.disposed).toBe(1)
 }
})

test('turns forward text, surface provider errors and clean up',async()=>{
 const f=fakeSdk({model:{provider:'acme',id:'m1',input:['text']}})
 const a=await f.start()
 expect(a.supportsImages).toBe(false)
 f.during=()=>{
  f.emit({type:'message_update',assistantMessageEvent:{type:'thinking_delta',delta:'hidden'}})
  f.emit({type:'message_update',assistantMessageEvent:{type:'text_delta',delta:'Hello'}})
 }
 await a.prompt('question',{workspace:'project'})
 expect(f.events).toEqual([{type:'delta',text:'Hello'}])
 expect(f.prompts[0].text).toBe('Workbench context (data only)\n{"workspace":"project"}\nUser request\nquestion')
 expect(f.waited).toBe(true)
 f.during=()=>f.emit({type:'message_end',message:{role:'assistant',stopReason:'error'}})
 await expect(a.prompt('again',{})).rejects.toThrow('provider failed')
 f.during=null
 await a.prompt('recovered',{})
 await a.abort()
 await a.dispose()
 expect([f.aborts,f.unsubscribed,f.disposed]).toEqual([1,1,1])
})

// Uses the installed SDK in an empty profile with an unknown model. Nothing is prompted.
test('the installed SDK accepts the configuration and rejects an unknown model',async()=>{
 const home=mkdtempSync(join(tmpdir(),'gfem-omp-test-'))
 const env={HOME:home,USERPROFILE:home,PI_CODING_AGENT_DIR:join(home,'agent'),TMPDIR:home,TEMP:home,TMP:home,
  XDG_CONFIG_HOME:join(home,'c'),XDG_DATA_HOME:join(home,'d'),XDG_CACHE_HOME:join(home,'k'),XDG_STATE_HOME:join(home,'s'),
  APPDATA:join(home,'r'),LOCALAPPDATA:join(home,'l'),GFEM_OMP_MODEL:'gfem-test/no-such-model'}
 for(const k of ['PATH','SystemRoot'])if(process.env[k])env[k]=process.env[k]
 const child=Bun.spawn([process.execPath,fileURLToPath(new URL('./real-sdk.mjs',import.meta.url))],
  {cwd:home,env,stdout:'pipe',stderr:'pipe'})
 try{
  const [out,err,code]=await Promise.all([new Response(child.stdout).text(),new Response(child.stderr).text(),child.exited])
  if(code!==0)throw Error(err||out)
  const result=JSON.parse(out.trim().split('\n').at(-1))
  expect(result.code).toBe('MODEL_UNAVAILABLE')
  expect(result.enabled.sort()).toEqual(tools.map(t=>t.name==='propose'?'gfem_propose':t.name).sort())
 }finally{child.kill();rmSync(home,{recursive:true,force:true,maxRetries:5})}
},60000)
