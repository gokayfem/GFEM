;(()=>{
'use strict'
const el=id=>document.getElementById('fl'+id)
const params={Scheme:'scheme',Dt:'dt',Iterations:'iterations',Rho:'rho0',Nu:'nu',Sound:'soundSpeed'}
let view,worker,scene,snap,running=false,busy=false,version=0
// The worker transfers independent snapshots. Keep a bounded tail of those
// references without converting or copying particle data on the simulation path.
const recent=[]
if(globalThis.GFEMSources)GFEMSources.fluids=()=>{
 if(!snap)return null
 return fluidSource(scene,recent.slice(),el('Field').value)
}
function fluidSource(scene,frames,key,limits){
 const radius=scene.spacing*.5
 const [field,unit]={speed:['Speed','m/s'],pressure:['Pressure','Pa'],density:['Density','kg/m³']}[key]
 const scalar=(s,i)=>key==='density'?s.rho[i]:key==='pressure'?s.pressure[i]:
  Math.hypot(s.v[3*i],s.v[3*i+1],s.v[3*i+2])
 let lo=limits?.lo??(key==='density'?Infinity:0),hi=limits?.hi??-Infinity
 for(const s of frames)for(let i=0;i<s.fluid;i++){
  const v=scalar(s,i)
  lo=Math.min(lo,v);hi=Math.max(hi,v)
 }
 if(limits){limits.lo=lo;limits.hi=hi}
 return {title:'Particle Fluids · '+scene.scheme,field,unit,lo,hi,factor:0,
  frames:frames.length,frame:frames.length-1,bounds:scene.box,worldUnit:'m',closed:false,
  note:limits?'Live SPH copy · expanding field range':frames.length===1?'Particle snapshot · run to capture more frames':'Recent worker snapshots · irregular time intervals',
  get(index=frames.length-1){
   const s=frames[index],points=new Float32Array(8*s.fluid)
   for(let i=0;i<s.fluid;i++){
    for(let k=0;k<3;k++)points[8*i+k]=s.x[3*i+k]
    points[8*i+6]=(scalar(s,i)-lo)/(hi-lo||1)
    points[8*i+7]=radius
   }
   return {points,time:s.time.toFixed(6)+' s'}
  }}
}
// Each worker owns one session. Engineering runs advance as fast as the
// solver allows to the requested end. Live copies use 60 Hz simulation
// boundaries paced by the worker clock, independently of display cadence.
function background(){
 const hz=60
 let session,active
 function fail(id,e){
  active=null
  postMessage({id,error:e.message})
 }
 function snapshot(meta){
  const state=session.snapshot(),buffers=[state.x.buffer,state.v.buffer,state.rho.buffer]
  if(state.pressure)buffers.push(state.pressure.buffer)
  postMessage({...meta,state},buffers)
 }
 // Backpressure gates only the field evaluation, copies and transfer. If a
 // preview is still pending, the eventual ACK collects the latest sample.
 function publish(job){
  const {id,tick,completedAt,previousAt,done}=job
  if(job.waiting||job.partial||(job.sent===tick&&!done))return
  if(!job.live&&!done&&performance.now()<job.nextPreview)return
  job.sent=tick
  job.waiting=true
  job.nextPreview=performance.now()+1000/hz
  snapshot({id,tick,completedAt,previousAt,more:!done,finished:done==='end'})
  if(done)active=null
 }
 function schedule(job,delay=0){
  // Yield to Pause, Reset and preview acknowledgments between bounded slices.
  // Avoid nested timer clamping when the worker has more work ready to run.
  if(delay<=0&&self.scheduler?.postTask)self.scheduler.postTask(()=>advance(job))
  else setTimeout(()=>advance(job),Math.ceil(delay))
 }
 function advance(job){
  if(job!==active||job.done)return
  try{
   const start=performance.now()
   const due=job.epoch+(job.tick+1)*1000/hz
   if(job.live&&due>start){schedule(job,due-start);return}
   const target=job.live?job.origin+(job.tick+1)/hz:job.target
   if(target<=session.time)throw Error('Time step too small to advance the case.')
   // Only the requested simulation boundary limits the adaptive solver.
   // Keep an unfinished live interval across slices, even if one substep
   // alone takes longer than the 8 ms CPU budget.
   do{session.step(target-session.time)}
   while(session.time<target&&performance.now()-start<8)
   job.partial=job.live&&session.time<target
   if(!job.partial){
    job.tick++
    job.previousAt=job.completedAt
    job.completedAt=performance.timeOrigin+performance.now()
    if(!job.live&&session.time>=target)job.done='end'
    publish(job)
   }
   if(!job.done)schedule(job,job.live&&!job.partial?job.epoch+(job.tick+1)*1000/hz-performance.now():0)
  }catch(e){fail(job.id,e)}
 }
 self.onmessage=({data})=>{
  const {id,initial,target,live,ack,pause}=data
  try{
   if(initial){
    active=null
    session?.close()
    session=sphRun(initial)
    if(!live){snapshot({id});return}
   }
   if(live||target!==undefined){
    const epoch=performance.now()
    active={id,target,live,epoch,origin:session.time,tick:0,sent:-1,
     completedAt:performance.timeOrigin+epoch,nextPreview:epoch+1000/hz}
    if(live)publish(active)
    advance(active)
   }else if(ack!==undefined||pause){
    if(!active||active.id!==id)return
    if(pause)active.done||='pause'
    else if(ack===active.sent)active.waiting=false
    publish(active)
   }else{
    session.step()
    snapshot({id})
   }
  }catch(e){fail(id,e)}
 }
}
function createFluidWorker(){
 const source=document.getElementById('elengine').textContent+'\n;('+background.toString()+')()'
 const url=URL.createObjectURL(new Blob([source],{type:'application/javascript'}))
 try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
function restartCase(){
 const saved=structuredClone(scene)
 // Keep the fixed boundary particles beyond the active fluid prefix.
 snap.x.forEach((v,i)=>saved.x[i]=v)
 snap.v.forEach((v,i)=>saved.v[i]=v)
 saved.time=snap.time
 return saved
}
// The renderer sees at most one unacknowledged frame. A slow frame drops
// only intermediate previews, while the Blood worker keeps integrating.
globalThis.startMediaFluid=({onFrame,onError})=>{
 const limits={},key=el('Field').value
 let copy,live,raf,stopped=false
 function stop(){
  stopped=true
  cancelAnimationFrame(raf)
  live?.terminate()
  live=null
 }
 function failLive(err){
  if(stopped)return
  stop()
  onError(err)
 }
 async function deliver({state,tick}){
  if(stopped)return
  try{
   await onFrame(fluidSource(copy,[state],key,limits))
   if(!stopped)live.postMessage({ack:tick})
  }catch(e){failLive(e)}
 }
 function start(){
  if(stopped)return
  try{
   if(!snap)throw Error('Wait for Particle Fluids to finish preparing a valid case.')
   copy=restartCase()
   live=createFluidWorker()
   live.onmessage=({data})=>{
    if(stopped)return
    if(data.error)return failLive(Error(data.error))
    raf=requestAnimationFrame(()=>deliver(data))
   }
   live.onerror=e=>{e.preventDefault();failLive(Error(e.message||'Live fluid worker failed.'))}
   live.onmessageerror=()=>failLive(Error('Could not read the live particle snapshot.'))
   live.postMessage({initial:copy,live:true})
  }catch(e){failLive(e)}
 }
 queueMicrotask(start)
 return {stop}
}
function status(text,error=false){
 el('Status').textContent=text
 el('Status').parentElement.classList.toggle('error',error)
}
function controls(){
 el('Run').disabled=el('Step').disabled=busy||!snap||running
 el('Pause').disabled=!running
 el('Save').disabled=el('CSV').disabled=el('VTU').disabled=!snap
 el('End').disabled=running
}
function draw(){
 if(!snap)return
 view.fluid(snap,scene,el('Field').value)
 el('Time').textContent=snap.time.toFixed(6)+' s · '+snap.steps+' steps'
 el('Count').textContent=snap.fluid.toLocaleString('en-US')
 el('Mass').textContent=+(snap.mass*snap.fluid).toPrecision(6)+' kg'
 el('Compression').textContent=(100*Math.max(0,Math.max(...snap.rho)/scene.rho0-1)).toFixed(2)+'%'
 el('Last').textContent=snap.dt?+snap.dt.toPrecision(4)+' s':'—'
}
function fail(message){
 worker?.terminate();worker=null
 running=busy=false
 snap=null
 el('Canvas').style.visibility=el('Overlay').style.visibility='hidden'
 for(const name of ['Time','Count','Mass','Compression','Last'])el(name).textContent='—'
 status(message,true);controls()
}
function send(data){
 busy=true;controls()
 worker.postMessage({id:version,...data})
}
function receive({data}){
 if(data.id!==version)return
 if(data.error)return fail(data.error)
 snap=data.state;busy=!!data.more
 const bytes=snap.x.byteLength+snap.v.byteLength+snap.rho.byteLength+(snap.pressure?.byteLength||0)
 recent.push(snap)
 if(recent.length>Math.min(96,Math.max(1,Math.floor(24*1024*1024/bytes))))recent.shift()
 el('Canvas').style.visibility=el('Overlay').style.visibility=''
 draw()
 if(data.more){worker.postMessage({id:version,ack:data.tick});return}
 status(data.finished?'End time reached':snap.steps?'Paused':'Ready')
 running=false;controls()
}
function load(initial){
 version++;running=false;snap=null;recent.length=0
 scene=initial
 el('Card').textContent=typeof scene.catalog?.name==='string'?scene.catalog.name+' · '+scene.catalog.origin:''
 for(const [id,key] of Object.entries(params))el(id).value=scene[key]
 el('G').value=scene.gravity?.[2]??''
 el('Case').textContent=el('Preset').selectedOptions[0].text
 el('Res').disabled=el('Preset').value==='file'
 const pbf=scene.scheme!=='WCSPH'
 el('Sound').disabled=pbf
 el('Iterations').disabled=!pbf
 el('Field').querySelector('[value=pressure]').disabled=pbf
 if(pbf&&el('Field').value==='pressure')el('Field').value='density'
 el('Note').textContent=scene.scheme==='DFSPH'?'Simplified DFSPH corrects compression rates and predicted density. Pressure is unavailable.':pbf?'PBF corrects positions to limit compression. Pressure is unavailable.':'WCSPH uses an adaptive step capped by the maximum step.'
 if((scene.time??0)>=+el('End').value)el('End').value=(scene.time??0)+.5
 status('Preparing particles…')
 if(!worker){
  worker=createFluidWorker()
  worker.onmessage=receive
  worker.onerror=e=>fail(e.message||'Fluid worker failed.')
 }
 send({initial})
}
function preset(){
 if(!el('Res').value||!el('Res').validity.valid)el('Res').value=12
 try{load(sphScene(el('Preset').value,+el('Res').value))}
 catch(e){version++;fail(e.message)}
}
catalogTargets.fluids={
 label:()=> 'Particle Fluids · all particles',
 hint:()=> 'Sets rest density and kinematic viscosity. Resets the current run. Numerical sound speed stays unchanged.',
 check:c=> c.phase!=='liquid'||!c.props.rho||!c.props.visc?'Requires a liquid with density and kinematic viscosity.':!scene||busy||running?'Open a particle scene and pause the run first.':'',
 apply(c){
  el('Rho').value=+(c.props.rho*1e12).toPrecision(15)
  el('Nu').value=c.props.visc
  configure(null,{name:c.name,origin:c.origin,source:c.source,note:c.note||'',...Cards.credits(c)})
 }
}
function configure(event,card){
 try{
  const initial=el('Preset').value==='file'?structuredClone(scene):sphScene(el('Preset').value,+el('Res').value)
  for(const [id,key] of Object.entries(params))initial[key]=id==='Scheme'?el(id).value:el(id).valueAsNumber
  if(!card&&scene?.rho0===initial.rho0&&scene.nu===initial.nu)card=scene.catalog
  if(card)initial.catalog=card
  else delete initial.catalog
  initial.gravity[2]=el('G').valueAsNumber
  load(initial)
 }catch(e){version++;fail(e.message)}
}
for(const id of [...Object.keys(params),'Res','G'])el(id).onchange=configure
el('Preset').onchange=preset
el('Reset').onclick=()=>el('Preset').value==='file'?load(scene):configure()
el('Run').onclick=()=>{
 const end=el('End').valueAsNumber
 if(!Number.isFinite(end)||end<=snap.time)return status('Set an end time later than the current time.',true)
 running=true;status('Running…');send({target:end})
}
el('Pause').onclick=()=>{running=false;status('Pausing…');send({pause:true})}
el('Step').onclick=()=>{status('Stepping…');send({})}
el('Field').onchange=draw
el('Style').onchange=()=>view.unlit(el('Style').value==='flat')
el('Fit').onclick=()=>view.fit()
el('ViewReset').onclick=()=>view.reset()
function download(text,ext,type){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([text],{type}))
 a.download='fluid-'+snap.time.toFixed(6)+'.'+ext
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
el('VTU').onclick=()=>download(globalThis.fluidVTU(snap),'vtu','application/xml')
el('CSV').onclick=()=>download(globalThis.fluidCSV(snap),'csv','text/csv')
el('Save').onclick=()=>{
 download(JSON.stringify(restartCase()),'json','application/json')
}
el('Open').onclick=()=>el('File').click()
el('File').onchange=async()=>{
 const file=el('File').files[0];if(!file)return
 el('File').value=''
 try{
  if(file.size>16*1024*1024)throw Error('Fluid case exceeds 16 MiB.')
  const data=JSON.parse(await file.text())
  if(!data?.gravity||!data?.x)throw Error('Expected a fluid case JSON file.')
  el('Preset').value='file';load(data)
 }catch(e){status(e.message,true)}
}
document.querySelector('[data-page=fluids]').addEventListener('click',()=>{
 if(view)return draw()
 view=globalThis.spatial(el('Canvas'),el('Overlay'))
 el('Style').onchange()
 preset()
})
})()
