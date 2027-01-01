// A display-only skin. Cancel paired facets of retained solid cells,
// leaving original exterior facets and the retained side of each new cut.
function peelElementSkin(top,axis,at,high){
 const nodes=new Set(),sides=new Map()
 let kept=0,internal=0
 for(const e of top.cells){
  const mid=e.ns.slice(0,e.t.corners).reduce((s,n)=>s+top.X[n][axis],0)/e.t.corners
  if(high?mid<at:mid>at)continue
  kept++
  for(const n of e.ns)nodes.add(n)
  e.t.faceNodes.forEach((local,i)=>{
   const inds=local.map(k=>e.ns[k]),key=inds.slice().sort((a,b)=>a-b).join(',')
   if(!sides.delete(key))sides.set(key,{e,inds,nc:e.t.faces[i].length})
  })
 }
 for(const [key,side] of sides)if(!top.bounds.has(key)){
  side.internal=true
  internal++
 }
 return {nodes,skins:[...sides.values()],kept,internal}
}
if(typeof module!=='undefined')module.exports=peelElementSkin
// Curved-face interpolation shared by the engineering viewport and Media.
function makeFaceGrid(){
 const lattice=new Map()
 function grid(nc,n,steps){
  const key=[nc,n,steps].join('-')
  if(lattice.has(key))return lattice.get(key)
  const t=ElementLibrary.quadFace(nc,n),q=[],tri=[],wire=[],ids=[],uv=[],shape=[]
  for(let j=0;j<=steps;j++){
   ids[j]=[]
   for(let i=0;i<=(nc===3?steps-j:steps);i++){
    const r=i/steps,s=j/steps
    ids[j].push(q.length)
    const basis=t.eval(nc===3?r:2*r-1,nc===3?s:2*s-1,0)
    q.push(basis.map(a=>a[0]));shape.push(basis);uv.push([r,s])
   }
  }
  for(let j=0;j<steps;j++)for(let i=0;i<ids[j].length-1;i++){
   const a=ids[j][i],b=ids[j][i+1],c=ids[j+1][i],d=ids[j+1][i+1]
   tri.push([a,b,c]);if(d!=null)tri.push([c,b,d])
   if(!j)wire.push([a,b])
   if(!i)wire.push([a,c])
   if(d==null)wire.push([b,c])
   if(nc===4&&i===steps-1)wire.push([b,d])
   if(nc===4&&j===steps-1)wire.push([c,d])
  }
  const padding=Math.max(0,...q.map(weights=>-weights.reduce((s,x)=>s+Math.min(x,0),0)))
  lattice.set(key,{q,tri,wire,uv,shape,padding});return lattice.get(key)
 }
 return grid
}
function makeElementView(el,probe){
 const ink=el('ink'),g=ink.getContext('2d'),gpu=el('gpu'),gl=gpu.getContext('webgl2',{antialias:true})
 const norm=v=>Math.hypot(...v),diff=(a,b)=>a.map((v,i)=>v-b[i])
 const frame=orthoFit()
 let draft,marked,pivotX=0
 let prog,model,top,res,picked,ang=.53,elev=.48,zoom=1,pan=[0,0],verts,faces,lines,rods,screen,range,mag,qty,supp,load
 const orient=typeof makeOrientationCube==='function'&&makeOrientationCube(el('view'),(azimuth,elevation)=>{
  ang=azimuth;elev=elevation;draw()
 })
 const neutral='#9fb6ce',supported='#3162cd',loaded='#cf4935',select='#ffe163'
 const rgb=col=>[1,3,5].map(i=>parseInt(col.slice(i,i+2),16)/255)
 const ramps={
  classic:['#192cc0','#076aff','#00bef5','#00dcca','#48d33f','#cde52c','#ffd52b','#ff7623','#dd251c'],
  sequential:['#363082','#344aa9','#246bb9','#0d8ba9','#0caa99','#4bc780','#a0d95c','#dce44a','#fff56c'],
  signed:['#253779','#2365ac','#4896c6','#a0cde4','#edf1ee','#f3ba95','#e5754d','#c03e36','#881e38']
 }
 const rampColors=Object.fromEntries(Object.entries(ramps).map(([key,r])=>[key,[...r,neutral,supported,loaded,select,'#20374b'].map(rgb)]))
 let palette,colors,mode
 const style=fieldOptions(el,rebuild,draw)
 const fmt=x=>String(+x.toPrecision(4))
 // Keep geometry, samples, color ranges and picks in solver units.
 const measure=el('fit').id==='pjfit'?globalThis.GFEMMeasure:null
 const nativeUnits={length:'mm',stress:'MPa',force:'N',temperature:'°C',relative:'relative'}
 const unit=k=>measure&&k!=='relative'?measure.unit(k):nativeUnits[k]
 const display=(v,k)=>measure&&k!=='relative'?measure.convert(v,k):v
 function fieldKind(){
  if(qty==='u')return res?.field?'temperature':res?.modal?'relative':'length'
  return qty==='axial'?'force':'stress'
 }
 function formatSample(value){
  const kind=fieldKind()
  return Number(display(value,kind).toPrecision(5))+' '+unit(kind)
 }
 const peel=document.createElement('button'),panel=document.createElement('div')
 const prefix=el('fit').id.slice(0,-3)+'Peel'
 peel.id=prefix;peel.textContent='Peel';peel.title='Reveal internal faces by hiding whole solid cells'
 peel.type='button';el('fit').after(peel)
 const extrema=typeof makeFieldExtrema==='function'&&makeFieldExtrema(el,peel,rebuild,formatSample)
 panel.id=prefix+'Panel'
 panel.setAttribute('role','group');panel.setAttribute('aria-label','Solid peel')
 panel.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between"><strong>Whole-cell peel</strong><button type="button" style="padding:2px 8px">Close</button></div>'+
  '<label><input type="checkbox"> Enable peel</label>'+
  '<div style="display:flex;gap:6px;margin-top:8px"><select aria-label="Peel axis"><option>X</option><option>Y</option><option>Z</option></select>'+
  '<select aria-label="Keep side"><option>Higher coordinates</option><option>Lower coordinates</option></select></div>'+
  '<input type="range" aria-label="Peel position" min="0" max="1000" value="500" style="width:100%;margin:10px 0 3px">'+
  '<output style="display:block;color:#005d71;font-weight:600"></output>'+
  '<div style="margin-top:6px">Uses undeformed corner averages. Internal faces can be probed but cannot receive assignments. Results and color scale cover the full mesh.</div>'
 dockViewOptions(el,peel,panel)
 const [enabled,position]=panel.querySelectorAll('input'),[axis,side]=panel.querySelectorAll('select')
 const report=panel.querySelector('output')
 let cut,cutTop,cutKey,meshNodes,exterior,objectTop,extent,rodcells,canPeel,hasTruss
 function peelPosition(){
  const bounds=extent[axis.selectedIndex]
  return bounds[0]+delta(bounds)*position.valueAsNumber/1000
 }
 function reportPeel(at){
  const label=axis.value+(side.selectedIndex?' ≤ ':' ≥ ')+fmt(display(at,'length'))+' '+unit('length')
  report.textContent=label+(cut?' · '+cut.kept+'/'+top.cells.length+' cells · '+cut.internal+' internal face'+(cut.internal===1?'':'s'):'')
 }
 function skin(){
  if(meshNodes!==top.X){
   meshNodes=top.X;enabled.checked=false;position.value=500;axis.selectedIndex=side.selectedIndex=0
   cutTop=null
  }
  const ok=canPeel
  peel.disabled=!ok
  peel.title=ok?'Reveal internal faces by hiding whole solid cells':'Peel needs a mesh of two or more 3D solid cells'
  if(!ok)enabled.checked=false
  const d=axis.selectedIndex,high=!side.selectedIndex
  const at=peelPosition()
  const key=[enabled.checked,d,at,high].join('/')
  if(cutKey!==key||cutTop!==top){
   cutKey=key;cutTop=top
   cut=enabled.checked?peelElementSkin(top,d,at,high):null
   reportPeel(at)
   peel.lastChild.textContent=cut?'Peel · '+axis.value:'Peel'
   peel.style.background=cut?'#d2eafb':''
  }
  return cut?.skins??exterior
 }
 function changePeel(){
  if(!draft&&(picked>=0||(!el('probe').hidden&&el('probe').textContent)))probe(-1)
  rebuild()
 }
 for(const ctrl of [enabled,position,axis,side])ctrl.oninput=changePeel
 function init(){
  if(gl)try{prog=fieldRenderer(gl,fieldShaders)}
  catch(e){console.warn('Field shader unavailable',e);prog=null}
 }
 init()
 gpu.addEventListener('webglcontextlost',event=>{event.preventDefault();prog=null;rebuild()})
 gpu.addEventListener('webglcontextrestored',()=>{init();rebuild()})
 const grid=makeFaceGrid()
 function interval(points,d){
  let min=Infinity,max=-Infinity
  for(const v of points){min=Math.min(min,v[d]);max=Math.max(max,v[d])}
  return [min,max]
 }
 let center,span,historyRef,historyPeak,historyMeanMax,fitPoints
 let animated,magnitudes,modeSource,modeVectors
 const facetIds=new WeakMap()
 const magnitude=u=>Math.hypot(u[0],u[1],u[2])
 function peak(U){
  let high=0
  for(let i=0;i<U.length;i++)high=Math.max(high,magnitude(U[i]))
  return high
 }
 const avg=([a,b])=>(a+b)/2,delta=([a,b])=>b-a
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 let skins,camera,fieldValues,fine,faceValues
 function rebuild(){
  if(!model)return
  const X=model.nodes,ext=ax=>[0,1,2].map(k=>interval(ax,k))
  if(top!==objectTop){
   objectTop=top;extent=ext(X)
   animated=magnitudes=modeSource=modeVectors=null
   exterior=[]
   for(const [id,f] of top.bounds)if(f.e.t.dim!==2){
    exterior.push(f);facetIds.set(f.inds,id)
   }
   rodcells=[]
   for(const e of top.cells){
    if(e.t.dim===2)exterior.push({e,inds:e.ns,nc:e.t.corners})
    if(e.ns.length<=2||e.e.type==='Truss3')rodcells.push(e)
   }
   canPeel=top.cells.length>1&&top.cells.every(c=>c.t.dim===3)
   hasTruss=rodcells.some(e=>e.e.type==='Truss3')
  }
  span=Math.max(...extent.map(delta))||1
  qty=res&&!draft?el('quantity').value:'bc'
  let U=res?.U
  if(!U&&(qty!=='bc'||res?.modal||rodcells.length))U=Array(X.length).fill([0,0,0])
  if(res?.modal){
   // Phase changes only the amplitude of the selected eigenvector.
   if(modeSource!==U){
    const div=peak(U)||1
    modeVectors=U.map(q=>[q[0]/div,q[1]/div,q[2]/div])
    modeSource=U
   }
   U=modeVectors
  }
  const frames=res?.steps?.frames||res?.transient?.frames
  if(frames!==historyRef){
   historyRef=frames;historyPeak=historyMeanMax=0
   for(const f of frames||[])for(const q of f.contact?.faceMean||[])historyMeanMax=Math.max(historyMeanMax,q.value)
   for(const f of frames||[])historyPeak=Math.max(historyPeak,peak(f.U))
  }
  let uMax=frames?historyPeak:0
  if(qty==='u'&&res.field==null){
   magnitudes??=new Float64Array(X.length)
   for(let i=0;i<U.length;i++){
    const v=magnitude(U[i])
    magnitudes[i]=v
    if(!frames)uMax=Math.max(uMax,v)
   }
  }else if(!frames&&qty!=='bc')uMax=peak(U)
  mag=qty==='bc'?0:el('mag').value==='auto'?uMax>span*1e-14?Math.max(1,Math.min(1e5,.067*span/uMax)):1:+el('mag').value
  if(res?.modal&&qty!=='bc')mag=.067*span
  const pressure=qty==='pressure'||qty==='meanP',peaks=pressure?new Map():null
  if(qty==='meanP'){
   const frame=res.frameContact??frames?.at(-1)?.contact
   for(const {face,value} of frame?.faceMean??[])if(value>0)peaks.set(face.join(','),value)
  }
  if(qty==='pressure')for(const result of res.results)for(const {face,pressure} of result.contact??[]){
   if(!face||!(pressure>0))continue
   const key=face.join(',')
   peaks.set(key,Math.max(peaks.get(key)??0,pressure))
  }
  const scalar=qty==='fluidP'?res.cellPressure:qty==='u'?(res.field??magnitudes):qty==='bc'?[]:pressure?[...peaks.values()]:res.results.map(v=>{
   const m=v.resultants?.[0]
   return qty==='vm'?v.peak:typeof m?.N==='number'?m.N:m?.force
  })
  range=null
  if(!res?.fieldLimits&&!(frames&&qty==='u')){
   let lo=Infinity,hi=-Infinity
   function collect(v){if(Number.isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}}
   for(const v of scalar)collect(v)
   if(qty==='axial')for(const e of rodcells)
    if(e.e.type==='Truss3')collect(res.results[e.id].resultants[1].force)
   if(lo<=hi)range=[lo,hi]
  }
  if(frames&&qty==='u')range=[0,historyPeak]
  if(res?.fieldLimits&&(qty==='u'||qty==='fluidP'))range=res.fieldLimits
  if(range&&pressure)range[0]=0
  if(qty==='meanP'&&historyMeanMax)range=[0,historyMeanMax]
  const tag=vals=>new Set(vals.flatMap(l=>l.nodes??model.groups?.[l.group]?.flat()??[]))
  if(qty==='bc'){supp=tag(model.supports);load=tag([...model.loads,...(model.obstacles??[])])}
  marked=qty==='bc'?FacetSelection.assignments(model):null
  function col(i,ns,v,axial){
   if(i===picked&&!pressure)return 12
   if(qty==='bc'){
    if(!marked.size&&!draft?.size)return 9
    let id=facetIds.get(ns)
    if(id===undefined){
     id=FacetSelection.key(ns);facetIds.set(ns,id)
    }
    if(draft?.has(id))return 12
    const face=marked.get(id)
    return face==='load'?11:face==='restraint'?10:9
   }
   const a=pressure?peaks.get(ns.join(',')):qty==='u'?v:axial??scalar[i]
   return !Number.isFinite(a)?9:delta(range)===0?0:Math.max(0,Math.min(8,8*(a-range[0])/delta(range)))
  }
  const m=mag*(res?.oscillation??1)
  // A translating part must not drag the camera or change the scale.
  fitPoints=frames||res?.modal?X:null
  // orthoFit caches by array identity. Reuse only when fitting X. Keep
  // appended rod and software tessellation data out of the reusable array.
  if(!m)verts=X.slice()
  else if(fitPoints){
   animated??=X.map(()=>[0,0,0])
   verts=prog&&!hasTruss?animated:animated.slice()
   for(let i=0;i<X.length;i++){
    const x=X[i],u=U[i],p=verts[i]
    p[0]=x[0]+m*u[0];p[1]=x[1]+m*u[1];p[2]=x[2]+m*u[2]
   }
  }else verts=X.map((x,i)=>[x[0]+m*U[i][0],x[1]+m*U[i][1],x[2]+m*U[i][2]])
  if(res?.modal){historyPeak=1;range=[0,uMax]}
  if(fitPoints){
   center=extent.map(avg)
   span+=2*mag*historyPeak
  }else{
   const bounds=m?ext(verts):extent
   center=bounds.map(avg);span=Math.max(span,...bounds.map(delta))
  }
  mode=style.palette.value
  if(mode==='auto')mode=qty==='fluidP'||qty==='axial'?'signed':'sequential'
  palette=ramps[mode];colors=rampColors[mode]
  if(mode==='signed'&&range){
   const limit=Math.max(Math.abs(range[0]),Math.abs(range[1]))
   if(limit>0)range=[-limit,limit]
  }
  faces=null;lines=null;rods=[]
  skins=skin()
  for(const e of rodcells){
   if(e.ns.length<=2)rods.push({i:e.id,ns:e.ns,shade:e.ns.map(n=>col(e.id,e.ns,magnitude(U[n])))})
   if(e.e.type==='Truss3'){
    const forces=qty==='axial'?res.results[e.id].resultants:null
    let previous
    for(let j=0;j<=12;j++){
     const p=j/12,w=[(1-p)*(1-2*p),p*(2*p-1),4*p*(1-p)]
     const at=X=>[0,1,2].map(d=>e.ns.reduce((v,n,k)=>v+w[k]*X[n][d],0))
     const force=forces?(1-p)*forces[0].force+p*forces[1].force:null
     const now={n:verts.push(at(verts))-1,color:col(e.id,e.ns,norm(at(U)),force)}
     if(previous)rods.push({i:e.id,ns:[previous.n,now.n],shade:[previous.color,now.color]})
     previous=now
    }
   }
  }
  const quality=style.quality.value
  fieldValues=scalar
  faceValues=peaks
  if(extrema)extrema.update(qty,scalar,top,res,cut,range)
  fine=quality==='fast'?2:quality==='fine'&&prog?(skins.length>5000?4:8):(skins.length<1500?4:2)
  if(prog){
   prog.geometry(skins,fine,grid)
   const patch=qty==='u'?(picked>=0?p=>p.e.id===picked?12:-1:null):p=>col(p.e.id,p.inds)
   prog.update(X,verts,center,qty==='u'?scalar:null,range,patch)
  }
  if(prog)return draw()
  // Full CPU triangulation is needed only by the software preview.
  faces=[];lines=[]
  const shades=Array(verts.length)
  for(const {inds:ns,nc,e,internal} of skins){
   const count=ns.length,layout=grid(nc,count,count>nc?fine:1)
   const origin=verts.length,shade=qty==='u'?null:col(e.id,ns)
   for(const weights of layout.q){
    const point=[0,0,0];let s=0
    for(let i=0;i<count;i++){
     const w=weights[i],n=ns[i]
     for(let k=0;k<3;k++)point[k]+=w*verts[n][k]
     if(qty==='u')s+=w*scalar[n]
    }
    verts.push(point);shades.push(shade??col(e.id,ns,s))
   }
   // Internal triangles still occlude surfaces behind them in pick().
   // Suppress the boundary node list so probe() cannot assign this face.
   for(const triplet of layout.tri)faces.push([e.id,...triplet.map(i=>origin+i),e.t.dim!==2&&!internal?ns:undefined])
   for(const pair of layout.wire)lines.push(pair.map(i=>origin+i))
  }
  verts.shades=shades
  draw()
 }
 const color=t=>{
  const i=Math.floor(t)
  return 'rgb('+colors[i].map((v,j)=>Math.round(255*(v+(t-i)*(colors[i+1][j]-v)))).join(',')+')'
 }
 function stroke(a,b,c,width=1){
  g.lineWidth=width;g.strokeStyle=c;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()
 }
 function text(s,x,y,style='13px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif',color='#122f49'){
  g.font=style;g.strokeStyle='#ffffffab';g.lineWidth=3;g.strokeText(s,x,y)
  g.fillStyle=color;g.fillText(s,x,y)
 }
 function draw(){
  const w=ink.clientWidth,h=ink.clientHeight
  if(!model||!w||!h)return
  const quality=style.quality.value
  const native=Math.min(2,devicePixelRatio)
  const ratio=quality==='fast'?Math.min(native,1):quality==='fine'?Math.max(native,2):native
  const dg=Math.min(ratio,Math.sqrt((quality==='fast'?1e6:8e6)/(w*h)),4096/Math.max(w,h))
  const d=quality==='fine'?dg:native
  for(const [c,z] of [[ink,d],[gpu,dg]]){
   const width=Math.max(1,Math.round(z*w)),height=Math.max(1,Math.round(z*h))
   if(c.width!==width||c.height!==height){c.width=width;c.height=height}
  }
  style.report(!!prog,gpu.width,gpu.height)
  g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h)
  const cs=Math.cos(ang),sn=Math.sin(ang),t=Math.sin(elev),u=Math.cos(elev)
  const a=[cs,-sn,0],b=[sn*t,cs*t,u],c=[-sn*u,-cs*u,t]
  screen=[]
  const small=w<540||h<325,pad=small?82:150
  const bounds=frame.measure(fitPoints||verts,a,b,center),margin=fitPoints?2*mag*historyPeak:0
  const s=zoom*Math.min(Math.max(10,w-pad-65)/(bounds.width+margin),Math.max(10,h-106)/(bounds.height+margin))
  pivotX=.5*(w+.7*pad)
  const ox=pivotX+pan[0],oy=.5*h+pan[1]
  camera={a,b,c,s,span,ox,oy,w,h}
  if(orient)orient(camera)
  if(prog){
   prog.draw(camera,style,colors,el('wire').checked)
  }else{
   projectAll()
   const depth=f=>screen[f[1]][2]+screen[f[2]][2]+screen[f[3]][2]
   for(const [,i,j,k] of faces.slice().sort((a,b)=>depth(a)-depth(b))){
    const p=screen[i],q=screen[j],r=screen[k]
    g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.lineTo(r[0],r[1]);g.closePath()
    g.fillStyle=color((verts.shades[i]+verts.shades[j]+verts.shades[k])/3);g.fill()
   }
   if(el('wire').checked)for(const [i,j] of lines)stroke(screen[i],screen[j],'#28456580',.75)
   text('Software preview',12,h-20)
  }
  for(const rod of rods){
   const [p,q]=rod.ns.map(project)
   if(q){
    const ramp=g.createLinearGradient(...p.slice(0,2),...q.slice(0,2))
    rod.shade.forEach((v,i)=>ramp.addColorStop(i,color(v)))
    stroke(p,q,'#172f45',8);stroke(p,q,ramp,6)
   }else {g.fillStyle=color(rod.shade[0]);g.fillRect(p[0]-7,p[1]-7,14,14)}
  }
  const dots=el('dots').checked
  if(dots||!skins.length||qty==='bc')for(let i=0;i<model.nodes.length;i++){
   if(cut&&!cut.nodes.has(i))continue
   const marks=qty==='bc'&&(supp.has(i)||load.has(i))
   if(!dots&&!marks&&skins.length)continue
   const p=project(i);g.beginPath();g.arc(p[0],p[1],!skins.length?4:2,0,Math.PI*2)
   g.fillStyle=!marks?'#17324a':load.has(i)?loaded:supported;g.fill()
   if(dots&&model.nodes.length<150)text(String(i+1),p[0]+4,p[1]-5,'11px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif')
  }
  if(marked)for(const id of new Set([...marked.keys(),...(draft||[])])){
   const side=top.bounds.get(id)
   if(side?.nc!==2)continue
   const [a,b,m]=side.inds.map(project),steps=m?8:1
   let p=a
   for(let j=1;j<=steps;j++){
    const t=j/steps,q=m?a.map((v,k)=>(1-t)*(1-2*t)*v+t*(2*t-1)*b[k]+4*t*(1-t)*m[k]):b
    const hue=draft?.has(id)?select:marked.get(id)==='load'?loaded:supported
    stroke(p,q,'#29415c',6);stroke(p,q,hue,4);p=q
   }
  }
  const x=small?8:23,y=small?23:34
  const kind=fieldKind()
  const title=({fluidP:'Fluid pressure',u:res?.field?'Temperature':res?.modal?'Mode shape':'Displacement',vm:'Peak von Mises',axial:'Axial force',pressure:'Contact pressure',meanP:'Contact pressure',bc:'Assignments'})[qty]
  text(qty==='bc'||kind==='relative'?title:title+' ('+unit(kind)+')',x,y,'600 15px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif')
  if(qty==='bc'){
   text('■ Restrained',x,y+24,'13px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif',supported);text(model.obstacles?.length?'■ Load or obstacle':'■ Loaded',x,y+45,'13px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif',loaded)
   if(draft)text(draft.nodes?'◆ Selected · '+draft.nodes.size+' nodes':'◆ Draft · '+draft.size,x,y+((model.equations||[]).length?87:66),'600 13px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif','#785500')
   const eq=model.equations||[]
   if(eq.length){
    const shade='#762da0'
    g.setLineDash([5,3])
    for(const c of eq.slice(0,1000)){
     const ids=c?.kind==='linear'&&Array.isArray(c.terms)?c.terms.slice(0,16).map(a=>a?.[0]):[c?.master,c?.slave]
     if(!Number.isInteger(ids[0])||cut&&!cut.nodes.has(ids[0]))continue
     const a=project(ids[0])
     if(a)for(const id of ids.slice(1))if(Number.isInteger(id)&&project(id)&&(!cut||cut.nodes.has(id)))stroke(a,screen[id],shade,2.4)
    }
    g.setLineDash([])
    text('┄ Coupling'+(eq.length>1000?' · first 1000':''),x,y+66,'13px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif',shade)
   }
  }else if(!range)text(qty==='pressure'?'No active contact':'No values',x,y+24)
  else{
   const axial=hasTruss?'Linear for Truss3':'First station'
   text(res?.modal?(range[1]?'Relative translation':'Rotation only'):(qty==='u'?(res?.field?'Nodal value':'Nodal magnitude'):qty==='fluidP'?'Cell · gray solid':qty==='vm'?'Element peak':qty==='pressure'?'Face peak':qty==='meanP'?'Face average':axial)+'   ×'+fmt(mag),x,y+21)
   const constant=delta(range)===0,y0=y+44,hh=constant?13:Math.min(228,h*.41)
   const ramp=g.createLinearGradient(0,y0+hh,0,y0)
   palette.forEach((v,i)=>ramp.addColorStop(i/8,v));g.fillStyle=constant?palette[0]:ramp;g.fillRect(x,y0,17,hh)
   g.lineWidth=1;g.strokeStyle='#385067';g.strokeRect(x,y0,17,hh)
   const n=hh>180?8:4
   for(let i=0;i<=(constant?0:n);i++)text(fmt(display(range[1]-delta(range)*i/n,kind)),x+24,y0+i*hh/n+4)
  }
  if(cut)text(cut.kept?'Peel · '+report.textContent:'No visible cells · adjust Peel',12,h-36,'600 12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif','#08596a')
  const origin=[w-60,h-55],axis=top.cells[0].mode===3?['r','z','']:['X','Y','Z']
  for(let j=0;j<3;j++){
   if(Math.hypot(a[j],b[j])<.1||!axis[j])continue
   const col=['#a82822','#17732c','#204caa'][j],pt=[origin[0]+32*a[j],origin[1]-32*b[j]]
   stroke(origin,pt,col,2.5);text(axis[j],pt[0]+10*a[j]-4,pt[1]-10*b[j]+4,'bold 12px Arial',col)
  }
  const pixelsPerUnit=s/display(1,'length')
  const target=Math.min(w*.29,180)/pixelsPerUnit,base=10**Math.floor(Math.log10(target)),dist=base*[10,5,4,2,1].find(v=>base*v<=target*1.001)
  const bar=dist*pixelsPerUnit
  for(let i=0;i<4;i++){g.fillStyle=i%2?'white':'#20364d';g.fillRect((w-bar)/2+i*bar/4,h-20,bar/4,6)}
  g.strokeStyle='#20364d';g.lineWidth=1;g.strokeRect((w-bar)/2,h-20,bar,6)
  g.save();g.textAlign='center'
  text(fmt(dist)+' '+unit('length'),w/2,h-26,'11px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif')
  g.restore()
  if(draft?.nodes&&typeof paintScope==='function')paintScope(g,draft,project,a,b,c,w,h,cut)
  if(extrema)extrema.paint(g,project,w,h)
 }
 function project(i){
  if(!verts[i])return
  if(!screen[i]){
   const {a,b,c,ox,oy,s}=camera,x=diff(verts[i],center)
   screen[i]=[ox+s*dot(a,x),oy-s*dot(b,x),dot(c,x)]
  }
  return screen[i]
 }
 function projectAll(){
  for(let i=0;i<verts.length;i++)project(i)
 }
 function pick(x,y,report=probe){
  if(!camera)return
  let depth=-Infinity,id=-1,ns,nodal
  for(const {e,inds,nc,internal} of skins){
   const layout=grid(nc,inds.length,inds.length>nc?fine:1)
   const p=inds.map(project)
   // Negative quadratic shape weights can place samples outside the
   // corner box. Expand by the actual worst negative sum in this grid.
   const inside=(v,d)=>{
    const [lo,hi]=interval(p,d),pad=layout.padding*(hi-lo)+1e-6
    return v>=lo-pad&&v<=hi+pad
   }
   if(!inside(x,0)||!inside(y,1))continue
   const points=layout.q.map(w=>{
    const q=[0,0,0]
    for(let i=0;i<w.length;i++)for(let d=0;d<3;d++)q[d]+=w[i]*p[i][d]
    return q
   })
   for(const [i,j,k] of layout.tri){
    const a=points[i],b=diff(points[j],a),c=diff(points[k],a),r=x-a[0],s=y-a[1],det=b[0]*c[1]-c[0]*b[1]
    if(Math.abs(det)<1e-8)continue
    const u=(r*c[1]-s*c[0])/det,v=(s*b[0]-r*b[1])/det,d=a[2]+u*b[2]+v*c[2]
    if(u<0||v<0||u+v>1||d<=depth)continue
    depth=d;id=e.id;ns=e.t.dim!==2&&!internal?inds:undefined
    if(qty==='u'){
     const ref=t=>{
      const uv=(1-u-v)*layout.uv[i][t]+u*layout.uv[j][t]+v*layout.uv[k][t]
      return nc===3?uv:2*uv-1
     }
     const basis=ElementLibrary.quadFace(nc,inds.length).eval(ref(0),ref(1),0)
     nodal=basis.reduce((v,[n],i)=>v+n*fieldValues[inds[i]],0)
    }
   }
  }
  // Match the rendered subdivision of quadratic exterior edges.
  let nearest=8
  if(!ns)for(const {e,inds} of top.bounds.values()){
   if(e.t.dim!==2)continue
   const [a,b,m]=inds.map(project),steps=m?fine:1
   let p=a
   for(let j=1;j<=steps;j++){
    const t=j/steps,q=m?a.map((v,k)=>(1-t)*(1-2*t)*v+t*(2*t-1)*b[k]+4*t*(1-t)*m[k]):b
    const r=x-p[0],s=y-p[1],u=q[0]-p[0],v=q[1]-p[1]
    const f=Math.max(0,Math.min(1,(u*r+v*s)/(u*u+v*v||1)))
    const dist=Math.hypot(r-f*u,s-f*v)
    if(dist<nearest){if(id!==e.id)nodal=undefined;nearest=dist;id=e.id;ns=inds}
    p=q
   }
  }
  for(const rod of rods){
   const [a,b=a]=rod.ns.map(project),r=x-a[0],s=y-a[1],[u,v]=diff(b,a)
   const t=Math.max(0,Math.min(1,(u*r+v*s)/(u*u+v*v||1)))
   if(Math.hypot(r-t*u,s-t*v)<8){id=rod.i;ns=undefined;nodal=undefined;break}
  }
  report(id,ns,nodal)
 }
 function fit(){frame.reset();zoom=1;pan=[0,0];draw()}
 function reset(){
  const t=top.cells[0].t
  const plane=t.dim===2||['Mixed','Frame2','Truss2','Truss3'].includes(model.type)
  ang=plane?0:.51;elev=plane?Math.PI/2:.54;fit()
 }
 el('reset').onclick=reset;el('fit').onclick=fit
 for(const id of ['quantity','mag'])el(id).onchange=rebuild
 for(const id of ['wire','dots'])el(id).onchange=draw
 let drag,raf
 ink.onpointerdown=e=>{ink.setPointerCapture(e.pointerId);drag={ang,elev,pan,x:e.clientX,y:e.clientY,shift:e.shiftKey||e.button===1}}
 ink.onpointermove=e=>{
  if(!drag||!ink.hasPointerCapture(e.pointerId))return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.move&&Math.hypot(dx,dy)<4)return
  drag.move=true
  if(drag.shift)pan=[drag.pan[0]+dx,drag.pan[1]+dy]
  else{ang=drag.ang+dx*.008;elev=drag.elev+dy*.008}
  if(!raf)raf=requestAnimationFrame(()=>{draw();raf=0})
 }
 ink.onpointerup=e=>{if(drag&&!drag.move&&e.button===0)pick(e.offsetX,e.offsetY)}
 function zoomBy(factor,x,y){
  const z=Math.max(.25,Math.min(15,zoom*factor))
  pan=orthoZoomPan(pan,z/zoom,x-pivotX,y-ink.clientHeight/2)
  zoom=z;draw()
 }
 ink.onwheel=e=>{
  e.preventDefault()
  zoomBy(orthoWheel(e),e.offsetX,e.offsetY)
 }
 function probed(id,ns,nodal){
  probe(id,ns,nodal)
  const out=el('probe')
  return (out.querySelector('strong')||out).textContent.trim()||'Element '+(id+1)
 }
 function probeCell(id){
  const cell=top.cells[id]
  if(!cell||!camera)return
  let face,depth=-Infinity
  for(const f of skins)if(f.e.id===id){
   const d=f.inds.slice(0,f.nc).reduce((s,n)=>s+project(n)[2],0)/f.nc
   if(d>depth){depth=d;face=f}
  }
  if(!face&&cell.t.dim===2)for(const f of top.bounds.values())if(f.e.id===id){face=f;break}
  const ns=face&&face.e.t.dim!==2&&!face.internal?face.inds:undefined
  const nodes=face?face.inds.slice(0,face.nc):cell.ns.slice(0,cell.t.corners||cell.ns.length)
  const nodal=qty==='u'&&nodes.length?nodes.reduce((s,n)=>s+fieldValues[n],0)/nodes.length:undefined
  return probed(id,ns,nodal)
 }
 if(typeof viewInput==='function')viewInput(ink,{
  orbit(dx,dy){ang+=dx*.008;elev+=dy*.008;draw()},
  pan(dx,dy){pan=[pan[0]+dx,pan[1]+dy];draw()},
  zoom:zoomBy,
  begin(){if(drag)drag.move=true},
  probe:{
   count:()=>model&&camera?top.cells.length:0,
   current:()=>picked>=0?picked:undefined,
   select:id=>model?probeCell(id):undefined,
   center(){
    if(!model||!camera)return
    let hit
    pick(pivotX,camera.h/2,(...args)=>hit=args)
    if(!(hit[0]>=0)){
     // Holes and frames can leave the center empty. Use the nearest drawn cell.
     let best=Infinity,id=-1
     const near=(i,n)=>{const a=project(n),d=Math.hypot(a[0]-pivotX,a[1]-camera.h/2);if(d<best){best=d;id=i}}
     for(const f of skins)near(f.e.id,f.inds[0])
     for(const r of rods)near(r.i,r.ns[0])
     return id<0?undefined:{index:id,text:probeCell(id)}
    }
    return {index:hit[0],text:probed(...hit)}
   }
  }
 })
 new ResizeObserver(draw).observe(el('view'))
 function refreshUnits(){
  if(!model)return
  reportPeel(peelPosition())
  if(extrema)extrema.refreshUnits()
  draw()
 }
 const isProject=el('fit').id==='pjfit'
 if(globalThis.GFEMSources)GFEMSources[isProject?'project':'elements']=()=>{
  if(!model||isProject&&el('view').style.visibility==='hidden'||!skins.length&&!rodcells.length)return null
  const kind=fieldKind(),values=range&&qty!=='bc'
  const title=isProject?el('name').value:model.name||el('title').textContent
  const field=qty==='bc'?'Geometry':res?.modal?'Mode shape':el(isProject?'field':'quantity').selectedOptions[0].textContent
  return gfemFiniteElementSource({
   title,field,unit:values?unit(kind):'',limits:values?range.map(v=>display(v,kind)):[0,1],
   X:model.nodes,skins,rodcells,cut,grid,fine,extent,qty,res,range,faceValues,
   closed:skins.length>0&&top.cells.every(e=>e.t.dim===3),
   factor:res?.field||!res?.U?0:mag*(res.oscillation??1),
   U:res?.modal?modeVectors:res?.U,scalar:fieldValues===magnitudes?fieldValues.slice():fieldValues
  })
 }
 return {reset,style,refreshUnits,data(m,t,r,i,selection){draft=selection;model=m;top=t;res=r;picked=i;rebuild()}}
}
