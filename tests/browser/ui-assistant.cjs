'use strict'
// The assistant dock against a scripted companion socket. No provider is involved.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const http=require('node:http')
const {join}=require('node:path')

function fakeSocket(){
 window.WebSocket=class{
  static OPEN=1
  constructor(url,key){Object.assign(this,{url,key,readyState:1,sent:[]});window.fake=this;setTimeout(()=>this.push({type:'ready',mcpAvailable:true}))}
  send(data){this.sent.push(JSON.parse(data))}
  push(msg){this.onmessage({data:JSON.stringify(msg)})}
  close(){this.readyState=3}
 }
}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64')

async function run(){
 const html=fs.readFileSync(join(__dirname,'../../dist/GFEM.html'))
 const server=http.createServer((req,res)=>{
  if(req.url!=='/'){res.statusCode=404;return res.end()}
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html)
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.setDefaultTimeout(8000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(fakeSocket)
  const ref=name=>page.locator('#gfemChat [data-ref='+name+']')
  const push=msg=>page.evaluate(m=>window.fake.push(m),msg)
  const sent=type=>page.evaluate(t=>window.fake.sent.filter(m=>m.type===t),type)
  const last=async()=>(await sent('prompt')).at(-1)
  const shows=async(name,text)=>ref(name).filter({hasText:text}).waitFor()
  const submit=async text=>{await ref('composer').fill(text);await ref('composer').press('Enter')}
  const key='a'.repeat(64)
  await page.goto('http://127.0.0.1:'+server.address().port+'/#assistant='+key)
  await ref('connect').waitFor()
  assert.equal(await page.evaluate(()=>location.hash),'')
  assert(await ref('provider').isHidden())

  // Nothing is sent before the provider and model are visible.
  await ref('connect').click()
  await shows('status','Starting OMP')
  assert.equal(await page.evaluate(()=>window.fake.key),key)
  await submit('first question')
  await shows('log','Wait for OMP to show its provider and model')
  assert.equal(await ref('composer').inputValue(),'first question')
  assert.equal((await sent('prompt')).length,0)
  await submit('/help')
  await shows('log','no provider needed')
  await push({type:'model',provider:'acme',model:'m-1',images:true})
  await shows('status','OMP connected')
  await shows('provider','Provider acme · Model m-1')
  assert(await page.locator('#gfemMcpAccess').isVisible())

  // A normal turn renders agent text as plain text.
  await submit('first question')
  let turn=await last()
  assert.equal(turn.model,'acme/m-1')
  assert.equal(turn.text,'first question')
  await push({type:'delta',turnId:turn.turnId,text:'<b id="injected">hi</b>'})
  await shows('log','<b id="injected">hi</b>')
  assert.equal(await page.locator('#injected').count(),0)
  await push({type:'call',id:'c1',source:'omp',name:'describe',args:{},turnId:turn.turnId})
  assert.equal((await sent('reply')).at(-1).result.ok,true)
  await push({type:'done',turnId:turn.turnId})
  assert(await ref('send').isEnabled())

  // Stop keeps the turn until the companion confirms.
  await submit('long question')
  turn=await last()
  await ref('stop').click()
  assert.equal((await sent('abort')).length,1)
  await shows('log','Stopping…')
  assert(await ref('send').isDisabled())
  await submit('follow-up')
  assert.equal((await sent('prompt')).length,2)
  assert.equal(await ref('composer').inputValue(),'follow-up')
  await push({type:'delta',turnId:turn.turnId,text:'late text'})
  await push({type:'call',id:'c2',source:'omp',name:'describe',args:{},turnId:turn.turnId})
  assert.equal((await sent('reply')).at(-1).result.code,'ACCESS_DENIED')
  await push({type:'done',turnId:turn.turnId})
  await shows('log','Stopped the reply.')
  assert(!(await ref('log').textContent()).includes('late text'))
  await ref('send').click()
  turn=await last()
  assert.equal(turn.text,'follow-up')

  // Rejected text and images return to the composer.
  await push({type:'error',turnId:turn.turnId,text:'Wait for the previous turn to finish.',rejected:true})
  await shows('log','Wait for the previous turn')
  assert.equal(await ref('composer').inputValue(),'follow-up')
  assert(!(await ref('log').textContent()).includes('follow-up'))
  await ref('files').setInputFiles({name:'ref.png',mimeType:'image/png',buffer:png})
  await ref('references').locator('img').waitFor()
  await ref('send').click()
  turn=await last()
  assert.equal(turn.images.length,1)
  await ref('composer').fill('newer draft')
  await push({type:'error',turnId:turn.turnId,text:'Choose an OMP model with image input and reconnect.',rejected:true})
  assert.equal(await ref('composer').inputValue(),'follow-up\nnewer draft')
  assert.equal(await ref('references').locator('img').count(),1)

  // A limit reached mid-answer keeps the transcript.
  await submit('big question')
  turn=await last()
  await push({type:'delta',turnId:turn.turnId,text:'partial answer'})
  await push({type:'error',turnId:turn.turnId,text:'OMP reached the limit of 40 tool calls for one turn.'})
  await shows('log','limit of 40 tool calls')
  assert.equal(await ref('composer').inputValue(),'')

  // The disclosure stays inside the dock on a narrow screen.
  await page.setViewportSize({width:390,height:844})
  const box=await ref('provider').boundingBox()
  assert(box.x>=0&&box.x+box.width<=390)
  await page.setViewportSize({width:1440,height:900})

  // Startup failures are shown and block chat while MCP stays available.
  await ref('disconnect').click()
  assert(await ref('provider').isHidden())
  await ref('connect').click()
  await shows('status','Starting OMP')
  await push({type:'model',error:'OMP is not installed. Run bun install in tools/agent, then reconnect.'})
  await shows('status','OMP unavailable')
  await shows('log','Run bun install')
  assert(await page.locator('#gfemMcpAccess').isVisible())
  await submit('anyone there?')
  assert.equal((await sent('prompt')).length,0)
  assert.equal(await ref('composer').inputValue(),'anyone there?')
  assert.deepEqual(errors,[])
  console.log('Checked assistant disclosure, stop handshake, draft restore and startup errors')
 }finally{await browser.close();server.closeAllConnections();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
