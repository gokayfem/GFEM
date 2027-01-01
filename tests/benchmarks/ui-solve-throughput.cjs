'use strict'
// node tests/benchmarks/ui-solve-throughput.cjs [GFEM.html]
// Measure contention in one tab, independent of the UI's study/navigation locks.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')

async function benchmark(hd){
 // Use the bundled Project engine and normal transferable result path. Keep
 // the worker warm but refactor the rotor for every request.
 const script=document.getElementById('elengine').textContent+`
 ;self.onmessage=({data:{p,id}})=>{
  const runner=GFEMProject.runner()
  postMessage({ready:true})
  const start=performance.now()
  const result=runner.execute(p,id)
  const end=performance.now(),packed=GFEMTransfer.pack(result)
  postMessage({result,start,end,origin:performance.timeOrigin,...packed},
    packed.values?[packed.blocks.buffer,packed.values.buffer]:[])
 }`
 const url=URL.createObjectURL(new Blob([script],{type:'application/javascript'}))
 const worker=new Worker(url)
 URL.revokeObjectURL(url)
 const p=GFEMProject.empty(),id=GFEMProject.addModel(p,gfemRotor,'structural',{})
 const src=GFEMSources.project(),data=src.get(0),box=GFEMStage.box(data,src.bounds)
 const gpu=document.createElement('canvas'),engine=GFEMStage.render(gpu),gl=gpu.getContext('webgl2')
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 const width=canvas.width=hd?1280:640,height=canvas.height=hd?720:360
 const style={light:12,sun:25,stage:0,finish:0,rough:32,haze:14,tile:1,ev:0,azimuth:0,
  tilt:6,expression:'base',influence:true,blend:70,caps:true,debug:0,outdoor:true,
  shadows:true,floor:true,aa:true,smooth:true,temporal:true}
 const pose={yaw:0,pitch:17,roll:3,shape:1,load:1,cut:.22,cutting:false,x:0,y:0,zoom:.84,reveal:1,t:0}
 let reference
 async function trial(mode){
  let done=false,bytes=0,fence,skipped=0,submitMs=0
  const draws=[]
  const draw=()=>{
   pose.yaw=-71+draws.length
   draws.push(performance.now())
   ctx.drawImage(engine.frame(width,height,data,src,box,pose,style,GFEMShot.palettes.Lagoon,
    mode==='export'?1.25:1,null,mode==='preview'),0,0,width,height)
   submitMs+=performance.now()-draws.at(-1)
  }
  // Start rendering only after the worker has deserialized the model.
  let begin
  const ready=new Promise(resolve=>{begin=resolve})
  const start=performance.now()
  const response=new Promise((resolve,reject)=>{
   worker.onerror=worker.onmessageerror=e=>{done=true;reject(Error(e.message||'Worker transport failed'))}
   worker.onmessage=e=>{
    if(e.data.ready)return begin()
    done=true
    resolve({...e.data,wallMs:performance.now()-start})
   }
   worker.postMessage({p,id})
  })
  async function media(){
   if(mode==='alone')return
   await ready
   while(!done){
    if(mode==='preview'){
     await new Promise(requestAnimationFrame)
     if(done)break
     if(fence){
      if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){skipped++;continue}
      gl.deleteSync(fence)
     }
     draw()
     if(!engine.history.active)throw Error('Preview history unavailable')
     fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
     gl.flush()
    }else{
     const movie=await GFEMMovie.encode({canvas,draw,format:'zip',frames:2,fps:30})
     if(movie.type!=='application/zip'||!movie.size)throw Error('Empty export')
     bytes+=movie.size
    }
   }
  }
  const [reply]=await Promise.all([response,media()])
  // Drain outstanding graphics work outside timing, before the next trial.
  if(fence)gl.deleteSync(fence)
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
  if(gl.isContextLost()||gl.getError())throw Error('WebGL failure')
  const offset=reply.origin-performance.timeOrigin
  const overlapping=draws.filter(t=>t>=offset+reply.start&&t<offset+reply.end).length
  if(mode!=='alone'&&!overlapping)throw Error('No '+mode+' draw during worker solve')
  const result=GFEMTransfer.restore(reply)
  if(!result.U.length||!result.results.length)throw Error('Missing rotor solution')
  const snapshot=JSON.stringify(result,(_,v)=>{
   if(typeof v==='number'&&!Number.isFinite(v))throw Error('Nonfinite result')
   return v
  })
  reference??=snapshot
  if(snapshot!==reference)throw Error('Rotor solution changed during '+mode)
  return {mode,workerMs:reply.end-reply.start,wallMs:reply.wallMs,draws:draws.length,overlapping,bytes,skipped,submitMs}
 }
 const adapter=gl.getExtension('WEBGL_debug_renderer_info')
 const renderer=adapter&&gl.getParameter(adapter.UNMASKED_RENDERER_WEBGL)
 const modes=['alone','preview','export'],trials=[]
 try{
  for(let i=0;i<2;i++)for(const mode of modes)await trial(mode)
  for(let pass=0;pass<2;pass++){
   for(let round=0;round<3;round++){
    for(const mode of modes)trials.push(await trial(mode))
    modes.push(modes.shift())
   }
   modes.reverse()
  }
  return {renderer,width,height,trials}
 }finally{worker.terminate()}
}

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:980}}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  const report=await page.evaluate(benchmark,process.argv.includes('--hd'))
  assert.deepEqual(errors,[])
  const summary={}
  for(const mode of ['alone','preview','export']){
   const rows=report.trials.filter(r=>r.mode===mode)
   assert.equal(rows.length,6)
   const median=key=>{
    const sorted=rows.map(r=>r[key]).sort((a,b)=>a-b)
    return (sorted[2]+sorted[3])/2
   }
   const workerMs=median('workerMs'),wallMs=median('wallMs')
   summary[mode]={workerMs,wallMs,solvesPerSecond:1000/workerMs,
    throughputVsAlone:(summary.alone?.workerMs??workerMs)/workerMs}
  }
  console.log(JSON.stringify({channel,version:browser.version(),summary,...report},null,2))
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

