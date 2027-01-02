;(()=>{
const view=document.createElement('dialog')
view.id='mediaStudio';view.setAttribute('aria-label','Media')
view.innerHTML=gfemMediaUI
const $=key=>view.querySelector('#ms'+key[0].toUpperCase()+key.slice(1))
const all=sel=>[...view.querySelectorAll(sel)]
const {format,pose,palettes,caption}=GFEMShot
const preview=$('Preview'),box=$('StageBox')
const gpu=document.createElement('canvas')
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const wrap=x=>x-360*Math.round(x/360)
let engine,session,playing=false,request,dirty,busy,live,stats
const lostMessage='GPU connection lost. Waiting for recovery…'
function renderer(){
 if(contextLost)throw Error(lostMessage)
 if(!engine){
  const next=GFEMStage.render(gpu)
  session.images.forEach((image,i)=>next.texture(i,image))
  engine=next
 }
 return engine
}
for(const name of Object.keys(palettes))$('Palette').add(new Option(name,name))
for(const input of all('.mediaEdit input[type=range]'))input.after(document.createElement('output'))
const numeric='samples lens focus aperture bevel sun haze ev rough tile loadFactor aspect size finish blend light stage debug section cut azimuth tilt camera seconds fps shape'.split(' ')
const bool='aa temporal floor ground denoise env liquid outdoor shadows bloom meter influence rampLoad blur labels reveal pulse contours smooth caps'.split(' ')
const string=['title','palette','effect']
 for(const name of Object.keys(GFEMEffects.effects))$('Effect').add(new Option(name,name))
const cameraKeys=['yaw','pitch','roll','zoom']
function info(msg,error=false){
 if(contextLost){msg=lostMessage;error=true}
 $('status').textContent=msg
 $('status').classList.toggle('error',error)
}
function current(){return session?.s}
function source(){return session?.src}
function status(){
 const src=source()
 if(!src)return
 info([src.field+(src.unit?' · '+src.unit:''),src.frames>1?src.frames+' samples':'Snapshot',src.note].filter(Boolean).join('   /   '))
}
function tab(name){
 for(const b of all('[data-tab]')){
  const active=b.dataset.tab===name
  b.setAttribute('aria-pressed',active)
  $(b.dataset.tab).hidden=!active
  b.disabled=!source()&&b.dataset.tab!=='Study'
 }
}
for(const b of all('[data-tab]'))b.onclick=()=>tab(b.dataset.tab)
function dimensions(s){
 const n=s.size,even=v=>2*Math.round(v/2)
 return [[even(n*16/9),n],[n,even(n*16/9)],[n,n],[n,even(n*5/4)]][s.aspect]
}
function initialCamera(sess){
 const [x,y,z]=sess.bounds?.extent||[1,1,1]
 const plate=z<Math.min(x,y)*.47
 return {yaw:plate?-78:x<y*.52?-25:y<x*.52?-56:-58,
  pitch:plate?61:24,roll:plate?-7:0,x:0,y:0,zoom:1}
}
function fit(p){
 const sess=session
 if(!sess.bounds)return p
 const [w,h]=dimensions(sess.s),m=Math.min(w,h)
 const cam=GFEMStage.view(p)
 const {center,norm,extent}=sess.bounds
 let x=.02,y=.02
 const update=(a,b,c,r)=>{
  const projected=row=>Math.abs(row[0]*a+row[1]*b+row[2]*c)+r
  x=Math.max(x,projected(cam[0]));y=Math.max(y,projected(cam[1]))
 }
 if(sess.src.frames>1||sess.src.bounds&&sess.data.points){
  for(let i=0;i<8;i++)update(...extent.map((v,j)=>v*(i&1<<j?-1:1)),0)
 }else for(const a of [sess.data.triangles,sess.data.lines,sess.data.points]){
  if(!a)continue
  for(let i=0;i<a.length;i+=8){
   const u=(a[i]-center[0])*norm,v=(a[i+1]-center[1])*norm,l=(a[i+2]-center[2])*norm
   update(u,v,l,a[i+7]*norm)
   if(sess.src.factor)update(u+a[i+3]*norm,v+a[i+4]*norm,l+a[i+5]*norm,0)
  }
 }
 Object.assign(p,{x:0,y:0,zoom:clamp(Math.min(.85*w/(m*x),.805*h/(m*y)),.2,4)})
 return p
}
function refresh(){
 const s=current()
 if(!s)return
 for(const k of [...numeric,...string,...cameraKeys]){
  const q=$(k),v=cameraKeys.includes(k)?s[session.key][k]:s[k]
  if(q.value!==String(v))q.value=v
  if(q.type==='range')q.nextElementSibling.textContent= k==='zoom'?v.toFixed(2)+'×':
    k==='ev'?format(v)+' EV':k==='tile'?format(v)+'×':Math.round(v)+(['shape','blend','cut','rough','haze','loadFactor','lens','focus','aperture'].includes(k)?'%':k==='bevel'?'‰':'°')
 }
 for(const k of bool)$(k).checked=s[k]
 for(const b of all('[data-key]'))b.setAttribute('aria-pressed',session.key===b.dataset.key)
 $('Plane').hidden=!s.section;$('Poses').hidden=s.camera!==3
 const d=session.data
 const triangles=d.scalarSkin?.geometry??d.motionSkin?.geometry??d.triangles
 const photoOK=!!triangles&&!d.lines&&!d.points&&triangles.length<=4800000&&!s.section&&s.debug===0&&s.expression==='base'
 $('TraceRender').disabled=$('TraceExport').disabled=!photoOK
 $('PhotoNote').textContent=photoOK?'Four light bounces. Exposure and roughness come from Surface. The top Export button uses the live renderer.':'Choose an uncut triangle surface (up to 200,000 triangles), Studio lighting and the Shaded expression.'
 $('SunPanel').hidden=!s.outdoor
 $('Stage').querySelector('[value="4"]').disabled=!!source().chart
 if(!s.influence)s.rampLoad=$('RampLoad').checked=false
 $('LoadFactor').disabled=$('RampLoad').disabled=!s.influence
 const possible=!!triangles&&source().frames===1&&!s.pulse&&!s.rampLoad&&!s.section
 if(session.bake&&(!possible||session.signature!==signature(s)))session.bake=null
 $('Bake').disabled=!possible
 $('Unbake').disabled=!session.bake
 $('BakeNote').textContent=session.bake?'Ambient visibility and one diffuse bounce baked.':possible?'Bake sky occlusion and one approximate diffuse bounce.':'Bake requires a stationary, uncut triangle surface.'
 $('Live').hidden=session.page!=='fluids'||!d.points||!!source().history
 $('Caps').disabled=!source().closed
 $('CutNote').textContent=source().closed?'Orange hatching marks the cut surface. No values are sampled inside the cut.':'Open geometry · cut surface stays open.'
 const ext=$('Export').value
 const movie=['zip','webm'].includes(ext)
 const frameLabel=dimensions(s).join(' × ')+(movie?'  /  '+s.seconds*s.fps+' frames':'')
 $('Output').textContent=ext==='glb'?'Full geometry · vertex colors':frameLabel
 $('save').disabled=!source()||ext==='glb'&&!!source().chart
 $('play').disabled=!source()||!!live
}
function pause(){
 playing=false
 if(!live){stats=null;$('Rate').textContent=''}
 cancelAnimationFrame(request)
 $('play').textContent='▶ Play'
}
function selectSource(src){
 const index=clamp(src.frame||0,0,src.frames-1)
 const data=src.get(index)
 const packed=data.scalarSkin||data.motionSkin
 const field=packed?(packed.motion?packed.motion.some((v,i)=>i%4===3&&v>=0):packed.field.some(v=>v>=0)):!src.chart&&[data.triangles,data.lines,data.points].some(a=>{
  if(a)for(let i=6;i<a.length;i+=8)if(a[i]>=0)return true
  return false
 })
 const bounds=src.chart?null:GFEMStage.box(data,src.bounds)
 const s={aa:true,temporal:true,floor:false,ground:true,denoise:true,env:false,samples:24,lens:53,focus:0,aperture:0,bevel:4,liquid:false,outdoor:false,sun:16,haze:25,ev:0,rough:31,tile:1,loadFactor:100,influence:false,rampLoad:false,
   blur:false,meter:true,shadows:true,bloom:true,expression:'base',effect:'Shaded',title:'',aspect:0,size:1080,finish:0,blend:src.history?15:100,light:0,
   stage:0,debug:0,section:0,cut:0,azimuth:0,tilt:0,camera:src.chart?0:1,
   seconds:6,fps:24,shape:100,labels:true,reveal:false,pulse:false,
   contours:true,smooth:true,caps:true,palette:'Lagoon'}
 Object.assign(session,{src,bounds,s,field,data,index,bake:null,traced:null,key:'a',t:src.frames>1?index/(src.frames-1):.5})
 s.a=fit(initialCamera(session))
 s.b={...s.a,yaw:wrap(s.a.yaw+60)}
 $('Compiler').textContent='';$('Expression').value='base'
 $('Title').placeholder=src.title
 $('Subject').textContent=src.title
 $('Note').textContent=src.note||src.field
 $('TimeNote').textContent=src.frames>1?'Playback steps through '+src.frames+' samples in order. Clip duration sets playback speed.':
     'Single snapshot. Camera and shader motion do not change solved values.'
 if(src.factor)$('TimeNote').textContent+=' Shape scales the displayed displacement (×'+format(src.factor)+').'
 for(const [key,ok] of Object.entries({fluid:session.page==='fluids'&&!!data.points,load:!!src.liveLoad,geo:!src.chart,shape:!!src.factor,color:field||src.chart,field})){
  for(const item of all('[data-'+key+']'))item.hidden=!ok
 }
 $('Export').querySelector('[value=glb]').disabled=!!src.chart
 $('Export').value='png'
 preview.hidden=false
 tab('Look');refresh();status();update()
}
function paint(sess,target,t,w,h,quality,blur=false){
 const {src,s,bounds}=sess,p=pose(s,src,t)
 if(p.index!==sess.index){
  sess.data=src.get(p.index);sess.index=p.index
 }
 const data=sess.data,palette=palettes[s.palette]
 if(target.width!==w||target.height!==h){target.width=w;target.height=h}
 const g=target.getContext('2d')
 g.clearRect(0,0,w,h)
 if(src.chart){
  if(s.stage<3){g.fillStyle=['#111f2c','#f3f8fc','#000'][s.stage];g.fillRect(0,0,w,h)}
  src.chart(g,w,h,p.index,palette,s.stage===1)
 }else{
  const engine=renderer()
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high'
  // High-rate result playback replaces geometry or fields every frame.
  // Avoid paying for history that will never have a matching sample.
  const cameraMotion=drag||playing&&s.camera!==0&&src.frames<=s.seconds*s.fps/2
  const steady=target===preview&&!!cameraMotion&&$('Detail').value!=='Economy'
  const frame=at=>g.drawImage(engine.frame(w,h,data,src,bounds,at,s,palette,quality,sess.bake,steady),0,0,w,h)
  if(blur&&s.blur&&s.debug===0){
   g.save();g.globalAlpha=1/3;g.globalCompositeOperation='lighter'
   // Integrate three short-shutter camera and procedural poses with a
   // held physical sample. Do not interpolate or invent solver states.
   for(const i of [-1,0,1])frame(pose(s,src,clamp(t+i/(8*s.fps*s.seconds),0,1)))
   g.restore()
  }else frame(p)
 }
 caption(g,w,h,src,s,p,data,sess.field)
}
// Adaptive responds to rendering work only. The displayed fps counter also
// includes idle time between solver samples and is deliberately independent.
let previewTimer
function resetPreviewTimer(){
 const timer=previewTimer
 if(timer?.query&&!timer.gl.isContextLost())timer.gl.deleteQuery(timer.query)
 previewTimer=null
}
function timePreview(){
 if(previewTimer?.owner!==stats)resetPreviewTimer()
 // Autoplay can reach the first paint before the lazy renderer exists.
 // Defer the probe until the next frame so this run still gets GPU timing.
 if(!engine&&!source().chart)return
 if(!previewTimer){
  const gl=source().chart?null:gpu.getContext('webgl2')
  const ext=gl?.getExtension('EXT_disjoint_timer_query_webgl2')
  previewTimer={owner:stats,gl,ext,warm:3,frames:0,cpuMs:0,gpuMs:0,slow:0,
   budget:1000/(live?30:Math.min(30,current().fps))}
 }
 const timer=previewTimer
 if(timer.warm){timer.warm--;return}
 const {gl,ext,query}=timer
 if(!ext||gl.isContextLost())return timer
 // One in flight, one availability check per subsequent preview. Never
 // request QUERY_RESULT until the driver has made the result available.
 if(query){
  const ready=gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)
  if(ready||timer.frames-timer.issued>=24){
   const disjoint=gl.getParameter(ext.GPU_DISJOINT_EXT)
   const ms=ready&&!disjoint?gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6:0
   gl.deleteQuery(query);timer.query=null
   if(Number.isFinite(ms)&&ms>0){
    timer.gpuMs=.5*timer.gpuMs+.5*Math.min(ms,2*timer.budget)
    timer.slow=ms>timer.budget*.95?timer.slow+1:0
   }else{
    timer.gpuMs=timer.slow=0
    timer.warm=3
   }
  }
 }
 if(!timer.query&&!timer.warm&&timer.frames%6===0){
  timer.query=gl.createQuery()
  if(timer.query){
   gl.beginQuery(ext.TIME_ELAPSED_EXT,timer.query)
   timer.issued=timer.frames
  }
 }
 return timer
}
function finishPreview(timer,elapsed){
 if(timer.query&&timer.issued===timer.frames)timer.gl.endQuery(timer.ext.TIME_ELAPSED_EXT)
 const budget=timer.budget
 // Ignore launch and resize spikes. Hysteresis keeps consecutive short
 // frames from immediately undoing a reduction in pixel count.
 timer.cpuMs=.8*timer.cpuMs+.2*Math.min(elapsed,2*budget)
 timer.frames++
 if(timer.frames%12!==0)return
 const ms=Math.max(timer.cpuMs,timer.gpuMs),before=stats.width
 if(ms>budget*.95&&(timer.cpuMs>budget*.95||timer.slow>=2))
  stats.width=Math.max(640,Math.min(stats.width,Math.max(preview.width,preview.height))-160)
 else if(ms<budget*.6)stats.width=Math.min(1200,stats.width+80)
 if(stats.width!==before)resetPreviewTimer()
}
// Keep only one GPU preview outstanding. Pending input stays in session,
// so a retry paints the latest pose even if its producer has since stopped.
let previewFence,waiting=false,contextLost=false
function cancelPreview(){
 cancelAnimationFrame(dirty)
 dirty=undefined;waiting=false
}
function releaseFence(){
 if(!previewFence)return
 const {gl,sync}=previewFence
 previewFence=null
 if(!gl.isContextLost())gl.deleteSync(sync)
}
gpu.addEventListener('webglcontextlost',event=>{
 event.preventDefault()
 contextLost=true
 busy?.abort(lostMessage)
 stopLive();pause();drag=null
 cancelPreview();releaseFence();resetPreviewTimer()
 engine=null
 if(session)session.traced=null
 lock(busy)
 info(lostMessage,true)
})
gpu.addEventListener('webglcontextrestored',()=>{
 contextLost=false
 lock(busy)
 if(!view.open||!session)return
 info('GPU connection restored.')
 update()
})
function fencePreview(){
 const gl=gpu.getContext('webgl2')
 if(!gl?.clientWaitSync||!gl.fenceSync||gl.isContextLost())return
 const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
 if(sync){
  previewFence={gl,sync}
  gl.flush()
 }
}
// The hosted page fetches the environment map on first use.
const envMissing=s=>s?.env&&globalThis.loadGFEMEnv&&!gfemEnvBytes
let envWait
function previewNow(force=false){
 if(!view.open||!source()||busy&&force!==true)return
 if(waiting)return
 cancelPreview()
 try{
  if(!source().chart){
   if(contextLost)return
   if(previewFence){
    const {gl,sync}=previewFence
    if(gl.isContextLost())return
    // Never block the UI thread. WAIT_FAILED falls back to drawing.
    if(gl.clientWaitSync(sync,0,0)===gl.TIMEOUT_EXPIRED){
     waiting=true
     return update(force===true)
    }
    releaseFence()
   }
  }
  const {s,t}=session
  if(envMissing(s)&&!source().chart){
   envWait??=loadGFEMEnv().then(()=>{envWait=null;update(force===true)},e=>{envWait=null;pause();info(e.message,true)})
   return
  }
  const [w,h]=dimensions(s),ratio=Math.min(box.clientWidth/w,box.clientHeight/h)
  if(!ratio)return
  preview.style.width=Math.floor(w*ratio)+'px';preview.style.height=Math.floor(h*ratio)+'px'
  const moving=!!(playing||live||drag||force===true)
  if(playing||live){
   const now=performance.now()
   if(!stats)stats={at:now,count:0,width:1100}
   if(now-stats.at>=800){
    const rate=stats.count*1000/(now-stats.at)
    $('Rate').textContent=rate.toFixed(1)+' fps'
    stats.count=0;stats.at=now
   }
   stats.count++
  }
  const detail=$('Detail').value
  const cap=detail==='Fine'?1800:detail==='Economy'?800:moving?(stats?.width||960):1400
  const quality=detail==='Fine'?(moving?1.4:1.85):moving||detail==='Economy'?1:1.65
  const q=Math.min(ratio*Math.min(1.5,devicePixelRatio),cap/Math.max(w,h))
  if(session.traced&&!moving)return
  session.traced=null
  const adaptive=detail==='Adaptive'&&stats&&(playing||live)
  if(!adaptive)resetPreviewTimer()
  const timer=adaptive&&timePreview(),start=timer&&performance.now()
  try{paint(session,preview,t,Math.ceil(w*q),Math.ceil(h*q),quality)}
  finally{if(timer)finishPreview(timer,performance.now()-start)}
  if(!source().chart)fencePreview()
  showTime(s,t)
 }catch(e){if(force===true)throw e;pause();info(e.message,true)}
}
function update(force=false){
 if(dirty!==undefined)return
 dirty=requestAnimationFrame(()=>{
  dirty=undefined;waiting=false
  // A deferred draw no longer has the producer's synchronous error handler.
  try{previewNow(force===true)}
  catch(e){busy?.abort();stopLive();info(e.message,true)}
 })
}
$('Detail').onchange=()=>{if(session)session.traced=null;update()}
new ResizeObserver(update).observe(box)
function showTime(s,t){
 $('clock').textContent=(s.seconds*t).toFixed(2)+' s'
 $('seek').value=Math.round(t*10000)
}
function play(){
 // Latch the timeline even if the final frame must wait on a GPU fence.
 if(playing){pause();showTime(current(),session.t);return update()}
 if(!source()||busy||contextLost)return
 playing=true;$('play').textContent='Ⅱ Pause'
 const s=current(),start=performance.now()-session.t*s.seconds*1000
 let last=-1
 function tick(now){
  if(!playing||!view.open||view.hidden||document.hidden)return pause()
  const t=((now-start)/(1000*s.seconds))%1
  const f=Math.floor(t*s.fps*s.seconds)
  if(f!==last){last=f;session.t=t;previewNow()}
  if(playing)request=requestAnimationFrame(tick)
 }
 request=requestAnimationFrame(tick)
}
$('play').onclick=play
$('seek').oninput=()=>{if(!source())return;pause();session.traced=null;session.t=Number($('seek').value)/10000;update()}
function keyframe(){
 pause()
 if(current().camera===3)session.t=session.key==='b'?1:0
 return current()[session.key]
}
for(const q of all('[data-key]'))q.onclick=()=>{session.key=q.dataset.key;keyframe();changed()}
function changed(){if(session.traced){session.traced=null;status()}refresh();update()}
for(const k of [...numeric,...bool,...string,...cameraKeys]){
 const q=$(k)
 q.oninput=()=>{
  if(!source())return
  pause()
  const s=current()
  if(cameraKeys.includes(k))keyframe()[k]=+q.value
  else s[k]=bool.includes(k)?q.checked:string.includes(k)?q.value:+q.value
  if(k==='env'&&s.env)s.outdoor=true
  if(k==='stage'&&s.stage===4||k==='finish'&&[3,4].includes(s.finish))s.outdoor=true
  if(k==='outdoor'&&!s.outdoor){s.env=false;if(s.stage===4)s.stage=0;if([3,4].includes(s.finish))s.finish=2}
  if(k==='camera'){session.key='a';keyframe()}
  if(k==='aspect')for(const key of ['a','b'])fit(s[key])
  if(k==='section'&&s.section===2)session.t=.5
  changed()
 }
}
function product(enamel){
 pause()
 const s=current()
 Object.assign(s,{floor:true,outdoor:true,env:true,rough:enamel?28:20,stage:0,light:7,sun:31,ev:-.2,
   finish:0,meter:false,blend:enamel?80:0,labels:enamel,contours:enamel,debug:0,
   lens:85,bevel:4,aperture:7,section:0,ground:true,denoise:true,expression:'base',effect:'Shaded'})
 $('Expression').value='base'
 changed()
}
function rotorPreset(id){
 const film=id==='film'
 pause()
 const s=current()
 Object.assign(s,{camera:1,light:0,ev:0,stage:1,finish:5,rough:94,blend:film?0:100,palette:'Lagoon',
   outdoor:false,env:false,floor:false,ground:false,shadows:false,bloom:false,haze:0,
   meter:false,labels:true,lens:85,aperture:7,effect:film?'Matte blue':'Shaded',
   contours:false,reveal:false,influence:true,loadFactor:200,rampLoad:true})
 Object.assign(s.a,{yaw:-72,pitch:12})
 s.expression=$('Expression').value=GFEMEffects.effects[s.effect]
 tab(film?'Shader':'Motion');changed()
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play()
}
$('product').onclick=()=>product(false)
$('coat').onclick=()=>product(true)
async function trace(save){
 return task(async(sess,signal,check)=>{
  const {s,src,data,t,bounds}=sess
  const p=pose(s,src,t),palette=palettes[s.palette],a=data.triangles
  if(sess.index!==p.index)throw Error('Wait for the selected sample to load.')
  // Keep one immutable sample's CPU geometry per open Media session. A
  // weak key lets the previous frame and its BVH go as soon as data changes.
  const key=[a,src,p.index,p.shape,p.load,s.smooth,!!src.factor,bounds.norm,...bounds.center]
  let cached=sess.traceCache?.get(data)
  if(!cached||!key.every((v,i)=>v===cached.key[i])){
   sess.traceCache=null
   cached=null
   info('Building ray acceleration structure…')
   await new Promise(r=>setTimeout(r,30));check()
   const geometry=gfemMediaBVH(data,bounds,p.shape*p.load,s.smooth?GFEMStage.normals(a,!!src.factor,data.normals):null)
   cached={key,geometry}
   if(geometry.tree.byteLength+geometry.mesh.byteLength<=36*1024*1024)
    sess.traceCache=new WeakMap([[data,cached]])
  }
  const scene={...cached.geometry,low:src.hi?src.lo/src.hi:0,maps:sess.images}
  const [w,h]=dimensions(s),canvas=document.createElement('canvas')
  const q=save?1:Math.min(1,800/Math.max(w,h))
  canvas.width=Math.round(w*q);canvas.height=Math.round(h*q)
  const progress=(i,n)=>{
   check();info('Path tracing · '+i+' / '+n+' samples')
   if(i!==1&&i!==n&&i%4!==0)return
   const g=preview.getContext('2d')
   g.clearRect(0,0,preview.width,preview.height)
   g.drawImage(canvas,0,0,preview.width,preview.height)
   caption(g,preview.width,preview.height,src,s,p,data,sess.field)
  }
  if(envMissing(s)){await loadGFEMEnv();check()}
  await gfemTraceFrame({canvas,scene,pose:p,s,palette,samples:s.samples,signal,progress})
  check();sess.traced=true
  if(save){
   caption(canvas.getContext('2d'),w,h,src,s,p,data,sess.field)
   const blob=await new Promise(r=>canvas.toBlob(r,'image/png'))
   check()
   if(!blob)throw Error('Could not encode the still.')
   download(blob,'png')
  }
  info('Traced '+(save?'PNG':'preview')+' · '+s.samples+' samples · '+canvas.width+' × '+canvas.height)
 })
}
$('TraceRender').onclick=()=>trace(false)
$('TraceExport').onclick=()=>trace(true)
$('fit').onclick=()=>{if(source()){fit(keyframe());changed()}}
$('Export').onchange=()=>{
 refresh()
 if($('Export').value==='glb')info('Full sampled geometry and field colors. Camera, section and studio lighting are excluded.')
 else status()
}
all('#msAxes button').forEach((b,i)=>b.onclick=()=>{
 pause()
 const s=current()
 s.azimuth=i===3?wrap(s.azimuth+180):i===1?90:0
 s.tilt=i===3?-s.tilt:i===2?90:0
 if(i===3)s.cut=-s.cut
 changed()
})
let drag
preview.onpointerdown=e=>{
 if(!source()||source().chart||busy)return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button===1}
 preview.setPointerCapture(e.pointerId);keyframe()
}
preview.onlostpointercapture=()=>{drag=null;update()}
preview.onpointermove=e=>{
 if(!drag||e.pointerId!==drag.id||busy)return
 const x=e.clientX-drag.x,y=e.clientY-drag.y,a=keyframe()
 drag.x=e.clientX;drag.y=e.clientY
 if(drag.pan){
  a.x=clamp(a.x+x*2/preview.clientWidth,-4,4);a.y=clamp(a.y-y*2/preview.clientHeight,-4,4)
 }else{a.yaw=wrap(a.yaw-x*.35);a.pitch=clamp(a.pitch+y*.35,-90,90)}
 changed()
}
preview.addEventListener('wheel',e=>{
 if(!source()||source().chart||busy)return
 e.preventDefault()
 const a=keyframe()
 a.zoom=clamp(a.zoom*Math.exp(clamp(-e.deltaY*.0015,-.3,.3)),.2,4)
 changed()
},{passive:false})
function download(data,ext){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(data)
 a.download='GFEM-'+(current().title||source().title||'media').replace(/[^\p{L}\d_-]+/gu,'-').slice(0,64)+'.'+ext
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function lock(token){
 cancelPreview()
 busy=token
 $('stop').hidden=!token
 for(const e of all('.mediaDesk,.mediaTools'))e.inert=Boolean(token)||contextLost
}
async function task(fn){
 if(busy)return
 stopLive();pause()
 const token=new AbortController(),sess=session
 lock(token)
 const check=()=>{if(token.signal.aborted||!view.open||session!==sess)throw Error('Cancelled')}
 try{await fn(sess,token.signal,check)}
 catch(e){if(session===sess&&token.signal.reason!==lostMessage)info(token.signal.aborted?'Cancelled':e.message,!token.signal.aborted)}
 finally{if(session===sess){lock(null);update()}}
}
$('stop').onclick=()=>busy?.abort()
$('topology').onclick=()=>task(async(sess,signal,check)=>{
 const src=await runMediaTopology($('budget').valueAsNumber/100,msg=>{check();info(msg)},signal,item=>{
  check()
  if(item.frame===0){selectSource(item);tab('Study')}
  sess.src=item;sess.t=1
  previewNow(true)
 },$('Angle').valueAsNumber)
 check();selectSource(src)
})
$('return').onclick=()=>{stopLive();pause();try{selectSource(session.active)}catch(e){info(e.message,true)}}
$('save').onclick=()=>task(async(sess,signal,check)=>{
 const ext=$('export').value,{s,src,t}=sess
 if(ext==='webm'&&s.stage===3)throw Error('WebM needs an opaque background. Choose a background or use PNG sequence for transparency.')
 const [w,h]=dimensions(s)
 const canvas=document.createElement('canvas')
 let blob
 info('Preparing export…')
 if(ext!=='glb'&&!src.chart&&envMissing(s)){await loadGFEMEnv();check()}
 if(ext==='glb'){
  const p=pose(s,src,t)
  if(s.influence)throw Error('Turn off Scale applied loads to export the original GLB geometry.')
  blob=gfemMediaGLB(src,p.index,p,{seconds:s.seconds,palette:palettes[s.palette]})
 }else if(ext==='png'){
  paint(sess,canvas,t,w,h,2)
  blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!blob)throw Error('Could not encode PNG.')
 }else{
  const frames=s.seconds*s.fps,loop=src.frames===1&&s.camera!==3
  canvas.width=w;canvas.height=h
  blob=await GFEMMovie.encode({canvas,signal,format:ext,frames,fps:s.fps,
   draw(i){check();paint(sess,canvas,i/(frames-(loop?0:1)),w,h,1.25,true)},
   progress(i,n){check();info('Rendering frame '+i+' / '+n)}
  })
 }
 check()
 download(blob,ext)
 info('Exported '+ext.toUpperCase()+' · '+format(blob.size/1048576)+' MiB')
})
$('Recipe').onclick=()=>{
 download(new Blob([JSON.stringify({format:'gfem-shot',version:1,settings:current(),time:session.t},null,2)],{type:'application/json'}),'json')
}
$('Load').onclick=()=>$('File').click()
function settings(j){
 const valid=b=>{if(!b)throw Error('Invalid shot settings. Choose a GFEM shot JSON file.')}
 const within=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b
 valid(GFEMProject.canonicalFormat(j?.format)==='gfem-shot'&&j.version===1&&within(j.time,0,1)&&j.settings)
 const p=j.settings,s={}
 if(!Object.hasOwn(p,'aa'))p.aa=true
 if(!Object.hasOwn(p,'temporal'))p.temporal=false
 for(const k of [...numeric,...string,...bool]){
  const x=p[k],q=$(k)
  valid(typeof x===typeof current()[k])
  if(q.tagName==='SELECT')valid([...q.options].some(opt=>opt.value===String(x)))
  if(q.type==='range')valid(within(x,+q.min,+q.max))
  if(k==='title')valid(x.length<=70)
  s[k]=x
 }
 for(const k of ['a','b']){
  const pose=s[k]={}
  for(const axis of [...cameraKeys,'x','y']){
   const q=$(axis),x=p[k]?.[axis]
   valid(within(x,q?+q.min:-4,q?+q.max:4))
   pose[axis]=x
  }
 }
 if(source().chart){s.camera=0;s.section=0;s.debug=0;if(s.stage===4)s.stage=0}
 s.expression=GFEMEffects.validate(p.expression)
 if(!source().liveLoad){s.influence=false;s.rampLoad=false}
 if(!source().chart)renderer().compile(s.expression)
 if(s.expression!==GFEMEffects.effects[s.effect])s.effect='Custom'
 if(!session.field)s.reveal=false
 if(session.page!=='fluids'||!session.data.points)s.liquid=false
 return s
}
$('File').onchange=()=>task(async(sess,signal,check)=>{
 const file=$('File').files[0];$('File').value=''
 if(!file)return
 if(file.size>32768)throw Error('Shot file exceeds 32 KiB.')
 const j=JSON.parse(await file.text())
 check();sess.s=settings(j);sess.key='a';sess.t=j.time
 $('Expression').value=sess.s.expression
 $('Compiler').className='';$('Compiler').textContent=''
 info('Shot settings applied to current source.');changed()
})
function stopLive(keep=true){
 if(!live)return
 cancelPreview()
 const {feed,frames}=live
 live=null;feed?.stop();pause()
 $('Live').textContent='Run fluids live';$('seek').disabled=false
 if(keep&&frames.length){
  const last=source(),lo=last.lo,hi=last.hi
  session.src={...last,frames:frames.length,frame:frames.length-1,note:'Recent live samples · spaced by index',
    get(i){
     const f=frames[i],points=f.data.points.slice()
     for(let k=6;k<points.length;k+=8)if(points[k]>=0)points[k]=(f.lo-lo+points[k]*(f.hi-f.lo))/(hi-lo||1)
     return {points,time:f.data.time}
    }}
  session.index=-1;session.t=1
  $('TimeNote').textContent='Playback samples the retained solver states in order.'
  refresh();status();update()
 }
}
$('Live').onclick=()=>{
 if(live){stopLive();return}
 pause()
 const run=live={frames:[],bytes:0},start=performance.now()
 const onError=e=>{if(live===run){stopLive();info(e.message,true);refresh()}}
 try{
  run.feed=startMediaFluid({onError,onFrame(src){
   if(live!==run)return
   const data=src.get(0)
   run.frames.push({data,lo:src.lo,hi:src.hi});run.bytes+=data.points.byteLength
   while(run.frames.length>1&&(run.frames.length>120||run.bytes>32*1048576))
     run.bytes-=run.frames.shift().data.points.byteLength
   Object.assign(session,{src,data,index:0,t:((performance.now()-start)/(current().seconds*1000))%1})
   previewNow(true)
   info('Live SPH · '+data.time+'   /   '+run.frames.length+' recent samples   /   Stop to replay or export')
  }})
  $('Live').textContent='Stop live';$('seek').disabled=true
  refresh()
 }catch(e){onError(e)}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopLive();pause()}})
function signature(s){return [s.influence,s.shape,s.loadFactor,s.palette,s.finish,s.blend].join('/')}
$('Unbake').onclick=()=>{session.bake=null;changed()}
$('Bake').onclick=()=>task(async(sess,signal,check)=>{
 const {s,src,t}=sess,p=pose(s,src,t)
 const light=await bakeGFEMLight(sess.data.triangles,sess.bounds,p.shape*p.load,palettes[s.palette],m=>{check();info(m)},signal)
 check();sess.bake=light;sess.signature=signature(s)
 info('Ambient light baked · '+(light.length/4).toLocaleString()+' vertices');changed()
})
function apply(code,effect){
 try{
  const s=current()
  renderer().compile(code)
  s.expression=code;s.effect=effect;s.debug=0
  $('compiler').textContent='Active · '+effect;$('compiler').className=''
  status();changed()
 }catch(e){
  $('effect').value=current().effect
  $('compiler').textContent=e.message;$('compiler').className='error'
  info('GLSL rejected. The previous shader is active.',true)
 }
}
$('effect').oninput=()=>{
 const name=$('effect').value
 const code=$('expression').value=GFEMEffects.effects[name]
 apply(code,name)
}
$('compile').onclick=()=>apply($('expression').value,'Custom')
function textureLabel(){
 $('maps').textContent=session.maps.filter(Boolean).join('  /  ')
}
function assignMaps(items){
 return task(async(sess,signal,check)=>{
  const engine=renderer()
  const images=[]
  for(const [slot,name,file] of items){
   if(file.size>16*1048576)throw Error('Limit each map to 16 MiB.')
   const img=new Image()
   img.src=typeof file==='string'?file:URL.createObjectURL(file)
   try{await img.decode()}finally{if(typeof file!=='string')URL.revokeObjectURL(img.src)}
   check()
   if(Math.max(img.naturalWidth,img.naturalHeight)>4096)throw Error('Limit each map to 4096 pixels per side.')
   images.push([slot,name,img])
  }
  for(const [slot,name,img] of images){engine.texture(slot,img);sess.maps[slot]=name;sess.images[slot]=img}
  Object.assign(sess.s,{outdoor:true,debug:0,finish:4,rough:69,blend:0})
  textureLabel();changed();info('Maps loaded. Raise Field mix to overlay solved values.')
 })
}
$('Rock').onclick=()=>assignMaps(gfemRock.map((url,i)=>[i,i?'OpenGL normal':'Rock Boulder Dry',url]))
$('ResetTex').onclick=()=>{
 engine?.texture(0,null);engine?.texture(1,null)
 session.maps=[];session.images=[];textureLabel();changed()
}
let slot
$('Paint').onclick=()=>{slot=0;$('Map').click()}
$('Bump').onclick=()=>{slot=1;$('Map').click()}
$('Map').onchange=()=>{
 const file=$('Map').files[0];$('Map').value=''
 if(file)assignMaps([[slot,file.name,file]])
}
function dispose(){
 stopLive(false);pause();busy?.abort();lock(null);session=null
 releaseFence();resetPreviewTimer();drag=null
 $('Maps').textContent='';$('Live').hidden=true
 engine?.clear()
 preview.width=preview.height=1
}
view.addEventListener('close',()=>{if(!view.open)dispose()})
// This runs in an isolated worker. Never add the example to the user's
// project or send their project to the worker. Retain just the display skin.
function rotorFrame(model){
 const p=GFEMProject.empty(model.name),id=GFEMProject.addModel(p,model)
 const r=GFEMProject.execute(p,id)
 if(!gfemCanScaleLoad(GFEMProject.resolve(p,id),r))throw Error('Rotor needs a proportional linear response.')
 const {X,bounds}=ElementLibrary.topology(model),skins=[...bounds.values()]
 const extent=[0,1,2].map(k=>{
  const x=X.map(row=>row[k])
  return [Math.min(...x),Math.max(...x)]
 })
 const scalar=r.U.map(([x,y,z])=>Math.hypot(x,y,z))
 const span=Math.max(...extent.map(([a,b])=>b-a)),peak=Math.max(...scalar)
 if(!(peak>0)||!Number.isFinite(peak))throw Error('Rotor displacement is unavailable.')
 const range=[Math.min(...scalar),peak],factor=Math.max(1,Math.min(1e5,.067*span/peak))
 const {get,...src}=gfemFiniteElementSource({
  title:model.name+' · drive load',field:'Displacement',unit:'mm',limits:range,
  X,skins,rodcells:[],grid:makeFaceGrid(),fine:4,extent,qty:'u',res:{liveLoad:true},
  range,closed:true,factor,U:r.U,scalar
 })
 return {src,data:get(0)}
}
let cachedRotor
async function loadRotor(signal){
 if(cachedRotor)return cachedRotor
 signal.throwIfAborted()
 const engine=document.getElementById('elengine').textContent
 const script=[engine,makeFaceGrid,gfemCanScaleLoad,gfemFiniteElementSource,rotorFrame,`
self.onmessage=({data})=>{
 try{
  const frame=rotorFrame(data)
  postMessage(frame,[frame.data.triangles.buffer])
 }catch(error){postMessage({error:error.message})}
}`].join('\n;\n')
 const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}))
 let worker,abort
 try{
  worker=new Worker(url)
  const {src,data}=await new Promise((resolve,reject)=>{
   abort=()=>reject(signal.reason)
   signal.addEventListener('abort',abort,{once:true})
   worker.onerror=event=>reject(Error(event.message||'Rotor worker failed.'))
   worker.onmessageerror=()=>reject(Error('Could not read the rotor result.'))
   worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data)
   worker.postMessage(gfemRotor)
  })
  signal.throwIfAborted()
  cachedRotor={...src,get:()=>data}
  return cachedRotor
 }finally{
  if(abort)signal.removeEventListener('abort',abort)
  worker?.terminate()
  URL.revokeObjectURL(url)
 }
}
function openMedia(demo=false){
 dispose()
 const page=document.querySelector('#pages .on').dataset.page
 session={page,maps:[],images:[]}
 let problem
 try{session.active=GFEMSources[page]?.()}catch(e){problem=e.message}
 GFEMPages.open(view,'Media')
 const active=session.active
 $('Current').textContent=active?.title||'Open a model or run a study, then return to Media.'
 $('Return').disabled=!active
 if(active&&!demo){
  try{
   selectSource(active)
   if(document.documentElement.dataset.startMedia==='ready'&&active.liveLoad){
    document.documentElement.dataset.startMedia=''
    rotorPreset(location.hash==='#film'?'film':'enamel')
   }
   return
  }catch(e){problem=e.message}
 }
 preview.hidden=true
 $('Subject').textContent=$('Note').textContent=$('Output').textContent=$('Clock').textContent=''
 $('save').disabled=$('play').disabled=true
 tab('Study')
 if(demo)info('Solving the six-spoke rotor…')
 else info(problem||'No simulation view available. Choose Optimize plate to create one.',!!problem)
}
document.querySelector('#mediaOpen').onclick=()=>openMedia()
globalThis.openGFEMShader=async id=>{
 if(!['enamel','film'].includes(id))throw Error('Unknown shader example.')
 openMedia(true)
 const opened=session
 await task(async(sess,signal,check)=>{
  const src=await loadRotor(signal)
  check()
  selectSource(src)
 })
 if(view.open&&session===opened&&source())rotorPreset(id)
}
})()
