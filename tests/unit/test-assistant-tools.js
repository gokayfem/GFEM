'use strict'
// Contract checks use the shared catalog without starting a server, UI or provider.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const read=file=>fs.readFileSync(path.join(__dirname,'../..',file),'utf8')
async function test(){
 const {tools,validCall}=await import('../../tools/agent/tools.mjs')
 const names=new Set(tools.map(t=>t.name))
 assert.equal(names.size,tools.length)
 for(const name of ['apply','commit','run','shell','eval','save','read_file']){
  assert(!names.has(name))
  assert(!validCall(name,{}))
 }
 const pages=[...read('web/templates/studio.html').matchAll(/data-page=["']?([a-z]+)/g)].map(m=>m[1])
 assert.equal(pages.length,13)
 const workspaces=tools.find(t=>t.name==='inspect').inputSchema.properties.workspace.enum
 assert.deepEqual([...workspaces].sort(),pages.sort())
 assert(validCall('describe',{}))
 assert(!validCall('describe',{file:'example'}))
 assert(validCall('inspect',{workspace:'project',cursor:12}))
 assert(!validCall('inspect',{workspace:'unknown'}))
 assert(!validCall('inspect',{cursor:-1}))
 assert(!validCall('focus',{studyId:2,group:'Bore'}))
 const target={document:'window-id',baseRevision:0}
 assert(validCall('focus',{...target,group:'Bore',studyId:2}))
 const proposal=(...operations)=>({requestId:'one',...target,operations})
 const clamp={op:'support.add',group:'Xmin',values:[0,0,null]}
 const force={op:'force.add',group:'Bore',vector:[1000,0,0]}
 const bore={op:'part.create',geometry:{kind:'bore',width:80,height:50,thickness:6,radius:10,hoop:32,radial:4,axial:2}}
 assert(validCall('propose',proposal(bore,clamp,force)))
 const rotor={op:'part.create',geometry:{kind:'rotor',diameter:190,depth:24}}
 assert(validCall('propose',proposal(rotor)))
 assert(!validCall('propose',proposal({...rotor,geometry:{kind:'rotor',diameter:190}})))
 assert(validCall('propose',proposal({op:'case.capture',name:'Trial'},{op:'load.set',index:1,value:.08})))
 assert(!validCall('propose',proposal()))
 assert(!validCall('propose',proposal(...Array(17).fill(clamp))))
 assert(!validCall('propose',proposal({...clamp,values:[false,0,0]})))
 assert(!validCall('propose',proposal({...force,vector:[1,2]})))
 assert(!validCall('propose',proposal({...force,vector:[1,2,Infinity]})))
 assert(!validCall('propose',proposal({...force,apply:true})))
 assert(!validCall('propose',proposal({op:'run'})))
 assert(!validCall('propose',{...proposal(force),baseRevision:0.5}))
 assert(!validCall('propose',proposal({...bore,geometry:{...bore.geometry,script:'unexpected'}})))
 require('../../web/ui/assistant-local')
 const context={project:{document:target.document,revision:0,studyId:2}}
 const calls=[]
 const accept=(name,args)=>{
  assert.equal(name,'propose')
  assert(validCall(name,args))
  calls.push(...args.operations)
  return {ok:true}
 }
 GFEMAgentLocal.run('/force East wall 120 0 -5',context,accept)
 GFEMAgentLocal.run('/pressure East wall 0.04',context,accept)
 assert.deepEqual(calls,[
  {op:'force.add',group:'East wall',vector:[120,0,-5]},
  {op:'pressure.add',group:'East wall',value:.04}
 ])
 assert.throws(()=>GFEMAgentLocal.run('/force 120 0 -5',context,accept))
 assert.equal(calls.length,2)
 console.log('Assistant tool catalog and request schemas passed')
}
test().catch(error=>{console.error(error);process.exitCode=1})
