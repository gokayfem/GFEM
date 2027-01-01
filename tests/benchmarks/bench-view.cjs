'use strict'
// node tests/benchmarks/bench-view.cjs [source-directory ...]
// Requires Playwright and Edge. No build, solver, server or external requests.
// Synthetic displacements exercise the viewer only. Submission includes the
// canvas overlay and GL calls, not a GPU fence. RAF cadence is not display FPS.
// Set BENCH_GPU=1 for a separate timer-query pass (sum of GL draws per frame,
// excludes clears, uploads and 2D overlay). Disjoint or missing timings are null.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const path=require('node:path')
const sourcePath=require('./source-path')
const fs=require('node:fs')
const crypto=require('node:crypto')
const fixtures=[
 ['chamber',require('../../src/studies/moving-fluid').example(12,3).model],
 ['lug',require('../../examples/lug-dense.json')]
]
const markup=`<!doctype html><style>body{margin:0}#view,canvas{width:900px;height:600px}canvas{position:absolute}</style>
<div id="view"><canvas id="gpu"></canvas><canvas id="ink"></canvas></div>
<button id="reset"></button><button id="fit"></button><output id="probe"></output>
<input id="quantity" value="u"><input id="mag" value="auto">
<input type="checkbox" id="wire" checked><input type="checkbox" id="dots">`

async function measure({model,count,warmup,gpuTiming}){
 const el=id=>document.getElementById(id)
 const view=makeElementView(el,()=>{}),top=ElementLibrary.topology(model)
 const ink=el('ink'),gl=el('gpu').getContext('webgl2')
 if(!gl)throw Error('WebGL2 required')
 const info=gl.getExtension('WEBGL_debug_renderer_info')
 const renderer=gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
 const frames=Array.from({length:24},(_,i)=>{
  const phase=i*Math.PI/12
  return {U:model.nodes.map(([x,y,z])=>[.003*z*Math.cos(phase),0,.01*x*Math.sin(phase)+.005*y])}
 })
 const transient={frames}
 const update=i=>view.data(model,top,{transient,U:frames[i%frames.length].U},-1)
 const raf=requestAnimationFrame.bind(window)
 const tick=()=>new Promise(raf)
 update(0)
 await tick()
 await tick()
 // Count bytes of supplied data only. Size-only allocations are separate.
 let bytes=0,textureBytes=0,allocated=0,draws=0,triangles=0,queries
 const timer=gpuTiming&&gl.getExtension('EXT_disjoint_timer_query_webgl2')
 for(const method of ['bufferData','bufferSubData','texSubImage2D','texImage2D',
                       'drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
  const call=gl[method].bind(gl)
  gl[method]=(...args)=>{
   if(method.startsWith('draw')){
    draws++
    const indexed=method.startsWith('drawElements')
    const instances=method.endsWith('Instanced')?args[indexed?4:3]:1
    if(args[0]===gl.TRIANGLES)triangles+=instances*args[indexed?1:2]/3
    if(queries){
     const query=gl.createQuery()
     queries.push(query)
     gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
     call(...args)
     gl.endQuery(timer.TIME_ELAPSED_EXT)
     return
    }
   }else if(method.startsWith('tex')){
    if(args[8]!=null){
     if(args[6]!==gl.RGBA||args[7]!==gl.FLOAT||!(args[8] instanceof Float32Array))
      throw Error('Unexpected texture upload format')
     const size=16*(method==='texSubImage2D'?args[4]*args[5]:args[3]*args[4])
     textureBytes+=size
     bytes+=size
    }
   }else{
    const source=args[method==='bufferData'?1:2]
    if(typeof source==='number')allocated+=source
    else if(source){
     const width=source.BYTES_PER_ELEMENT||1
     bytes+=args[4]?args[4]*width:source.byteLength-(args[3]||0)*width
    }
   }
   return call(...args)
  }
 }
 // Drive the actual orbit handler. Only pointer capture is simulated.
 // Forward its scheduled draw into the same native RAF loop as timeline.
 ink.setPointerCapture=()=>{}
 ink.hasPointerCapture=()=>true
 ink.onpointerdown({pointerId:1,clientX:0,clientY:0})
 function orbit(i){
  let callback
  window.requestAnimationFrame=fn=>{callback=fn;return 1}
  try{ink.onpointermove({pointerId:1,clientX:8+i*6,clientY:30*Math.sin(i/10)})}
  finally{window.requestAnimationFrame=raf}
  if(!callback)throw Error('No orbit draw scheduled')
  callback(performance.now())
 }
 const summary=values=>{
  values.sort((a,b)=>a-b)
  const p=q=>+values[Math.ceil(q*values.length)-1].toFixed(3)
  return {median:p(.5),p95:p(.95)}
 }
 async function sample(action){
  const cpu=[],interval=[],spacing=[],uploads=[],textures=[],allocations=[],calls=[],tris=[]
  let t=await tick()
  let wall=performance.now()
  for(let i=0;i<warmup+count;i++){
   bytes=textureBytes=allocated=draws=triangles=0
   const start=performance.now()
   action(i)
   const elapsed=performance.now()-start
   if(!triangles)throw Error('No WebGL triangles submitted')
   const next=await tick()
   const now=performance.now()
   if(i>=warmup){
    cpu.push(elapsed);interval.push(next-t);uploads.push(bytes)
    textures.push(textureBytes)
    spacing.push(now-wall)
    allocations.push(allocated);calls.push(draws);tris.push(triangles)
   }
   t=next
   wall=now
  }
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL failure')
  return {submitMs:summary(cpu),rafIntervalMs:summary(interval),callbackSpacingMs:summary(spacing),
   meanCallbackSpacingMs:+(spacing.reduce((s,x)=>s+x,0)/count).toFixed(3),uploadBytes:summary(uploads),
   textureUploadBytes:summary(textures),allocationOnlyBytes:summary(allocations),
   drawCalls:summary(calls),triangles:summary(tris)}
 }
 async function gpuPass(action){
  if(!timer)return null
  const batches=[]
  gl.getParameter(timer.GPU_DISJOINT_EXT)
  for(let i=0;i<warmup+count;i++){
   await tick()
   if(i>=warmup)batches.push(queries=[])
   action(i)
   queries=null
  }
  const all=batches.flat()
  try{
   if(!all.length)return null
   for(let i=0;i<60;i++){
    await tick()
    if(gl.getParameter(timer.GPU_DISJOINT_EXT))return null
    if(all.every(q=>gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))){
     const times=batches.map(batch=>batch.reduce((sum,q)=>sum+gl.getQueryParameter(q,gl.QUERY_RESULT),0)/1e6)
     return times.every(t=>t>0)?summary(times):null
    }
   }
   return null
  }finally{all.forEach(q=>gl.deleteQuery(q))}
 }
 const orbitStats=await sample(orbit)
 view.reset()
 const timelineStats=await sample(update)
 if(gpuTiming){
  update(0)
  orbitStats.gpuDrawMs=await gpuPass(orbit)
  view.reset()
  timelineStats.gpuDrawMs=await gpuPass(update)
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('GPU timing failure')
 }
 return {renderer,isolated:crossOriginIsolated,canvas:[gl.drawingBufferWidth,gl.drawingBufferHeight],
  nodes:model.nodes.length,cells:top.cells.length,facets:top.bounds.size,
  orbit:orbitStats,timeline:timelineStats}
}

async function run(){
 const roots=process.argv.slice(2)
 if(!roots.length)roots.push(path.resolve(__dirname,'../..'))
 const channel=process.env.BROWSER_CHANNEL||'msedge',count=60,warmup=12
 const gpuTiming=process.env.BENCH_GPU==='1'
 const browser=await chromium.launch({channel,headless:true})
 try{
  const runs=[]
  for(const root of roots){
   const read=file=>fs.readFileSync(sourcePath(root,file),'utf8')
   const script=name=>read(name+'.js')
   const scripts=['src/mesh/shapes','src/solver/structural','src/project/contract','src/project/regions','src/mechanics/elements','src/mesh/facet-selection','web/ui/ortho-fit'].map(script)
   if(fs.existsSync(sourcePath(root,'web/shaders/field.vert.glsl'))){
    const shaders=['web/shaders/field.vert.glsl','web/shaders/field.frag.glsl'].map(read)
    scripts.push('const fieldShaders='+JSON.stringify(shaders),script('web/ui/field-renderer'),script('web/ui/field-options'))
   }
   scripts.push(script('web/ui/element-view'))
   const source=scripts.join('\n;\n')
   const run={root:path.basename(path.resolve(root)),sha256:crypto.createHash('sha256').update(source).digest('hex')}
   for(const [name,model] of fixtures){
    const page=await browser.newPage({viewport:{width:960,height:680},deviceScaleFactor:1})
    page.on('pageerror',e=>console.error(e))
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:markup,
     headers:{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}}))
    await page.goto('https://bench.invalid/')
    await page.addScriptTag({content:source})
    run[name]=await page.evaluate(measure,{model,count,warmup,gpuTiming})
    await page.close()
   }
   runs.push(run)
  }
  console.log(JSON.stringify({channel,version:browser.version(),count,warmup,runs},null,2))
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
