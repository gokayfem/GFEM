// Builds one real OMP session without prompting, then reports its effective tools.
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {createAssistant} from '../../tools/agent/omp.mjs'
import {tools} from '../../tools/agent/tools.mjs'

const entry=new URL('../../tools/agent/omp.mjs',import.meta.url)
const sdk=await import(pathToFileURL(createRequire(entry).resolve('@oh-my-pi/pi-coding-agent')).href)
let enabled,code='none'
const spy={...sdk,createAgentSession:async options=>{
 const result=await sdk.createAgentSession(options)
 enabled=result.session.getEnabledToolNames()
 return result
}}
try{
 const a=await createAssistant({tools,cwd:process.cwd(),invoke:async()=>({ok:false}),emit(){},sdk:spy})
 await a.dispose()
}catch(e){
 if(!e.code)throw e
 code=e.code
}
console.log(JSON.stringify({code,enabled}))
process.exit(0)
