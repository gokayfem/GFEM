const canvas=$('ink'),gpu=$('gpu'),ctx=canvas.getContext('2d'),gl=gpu.getContext('webgl2',{antialias:true})
const partFit=orthoFit()
let partCenterX=0
let program,angle,elev,zoom,pan,cubeFaces=[],sceneCache=null,projectNode,vertexBuffer,topologyBuffer,loc
const flags={edges:true,mesh:false,extrema:false}
const palette=['#192cc0','#076aff','#00bef5','#00dcca','#48d33f','#cde52c','#ffd52b','#ff7623','#dd251c']
const setupColors=['#b3c6d9','#3162cd','#e7603e','#ae58ca','#74b2c9','#dca369']
const rgb=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255)
function initSurface(){try{
 program=gl.createProgram()
 const vert=`#version 300 es
 layout(location=0) in vec4 pt;
 layout(location=1) in vec2 tex;
 layout(location=2) in vec4 edge;
 uniform float depth;uniform vec3 eye; uniform vec2 scale,offset;
 out vec3 pos;out vec2 uv;out float value;flat out vec4 borders;flat out int region;
 `+$('cam').textContent+`
 void main(){
 pos=pt.xyz*cameraMatrix(eye,vec3(0.),0.);
 gl_Position=vec4(pos.xy*scale+offset,pos.z/depth,1.);
 value=pt.w;uv=tex;borders=edge;
 region=int(edge.x)/2;borders.x=mod(edge.x,2.);}`
 const frag=`#version 300 es
 precision highp float;
 uniform vec3 palette[15]; uniform vec3 style; uniform float dpr;
 uniform int candidate; flat in int region;
 in vec3 pos;in float value;in vec2 uv;flat in vec4 borders;out vec4 pixel;
 void main(){
 vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
 float t=clamp(value,0.,1.);
 // Keep the nine band interiors exact, filtering only at a threshold.
 float band=t*9.,boundary=floor(band+.5);
 float aa=min(.49,.5*length(vec2(dFdx(band),dFdy(band))));
 float discrete=aa<.00001?floor(band):boundary-1.+smoothstep(-aa,aa,band-boundary);
 float c=style.z>0.?clamp(discrete,0.,8.):t*8.;
 vec3 base=value<-.5?palette[8+int(-value+.5)]:mix(palette[int(c)],palette[min(8,int(c)+1)],fract(c));
 // Euclidean pixel distances keep diagonal edges the same width during orbit.
 vec2 dx=dFdx(uv),dy=dFdy(uv);
 vec2 grad=max(sqrt(dx*dx+dy*dy),vec2(.000001));
 vec4 dist=vec4(uv.y,1.-uv.x,1.-uv.y,uv.x)/grad.yxyx;
 vec4 strength=max(borders*style.x,.66*vec4(style.y));
 vec4 halfWidth=dpr*mix(vec4(.45),vec4(.73),borders*style.x);
 vec4 ink=strength*(1.-smoothstep(halfWidth-.65,halfWidth+.65,dist));
 float line=max(max(ink.x,ink.y),max(ink.z,ink.w));
 float light=.63+.42*max(0.,dot(-n,normalize(vec3(-.23,.64,-.84))));
 if(region==candidate)base=mix(base,vec3(1.,.84,.13),.86);
 pixel=vec4(mix(light*base,vec3(.035,.09,.17),.87*line),1.);
 }`
 for(const [k,code] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
  const shader=gl.createShader(k);gl.shaderSource(shader,code);gl.compileShader(shader)
  need(gl.getShaderParameter(shader,gl.COMPILE_STATUS),gl.getShaderInfoLog(shader));gl.attachShader(program,shader)
 }
 gl.linkProgram(program);need(gl.getProgramParameter(program,gl.LINK_STATUS),gl.getProgramInfoLog(program))
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST)
 vertexBuffer=gl.createBuffer();topologyBuffer=gl.createBuffer()
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
 gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer)
 gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0)
 gl.bindBuffer(gl.ARRAY_BUFFER,topologyBuffer)
 gl.vertexAttribPointer(1,2,gl.UNSIGNED_BYTE,false,6,0)
 gl.vertexAttribPointer(2,4,gl.UNSIGNED_BYTE,false,6,2)
 for(let i=0;i<3;i++)gl.enableVertexAttribArray(i)
 loc=Object.fromEntries(['depth','eye','scale','offset','style','candidate','dpr'].map(k=>[k,gl.getUniformLocation(program,k)]))
 gl.uniform3fv(gl.getUniformLocation(program,'palette[0]'),[...palette,...setupColors].flatMap(rgb))
}catch(e){program=null;console.warn(e)}}
if(gl)initSurface()
gpu.addEventListener('webglcontextlost',e=>{e.preventDefault();program=null;paint()})
gpu.addEventListener('webglcontextrestored',()=>{sceneCache=null;initSurface();paint()})
const normalize=x=>mul(x,1/Math.max(1e-20,norm(x)))
function size(c,overlay){
 let w=c.clientWidth,h=c.clientHeight,d=Math.min(2,devicePixelRatio)
 const width=Math.round(w*d),height=Math.round(h*d)
 if(overlay&&c.width===width&&c.height===height){
  overlay.resetTransform();overlay.clearRect(0,0,width,height)
 }else{c.width=width;c.height=height}
 return [w,h,d]
}
const setupId=q=>{
 if(tab==='mat')return p.tip&&q.elem>=(state.m.split??state.m.H.length/2)?5:4
 if(['geo','mesh'].includes(tab))return 0
 let held=p.bc==='custom'?q.side<2&&p.custom.slice(q.side*3,q.side*3+3).some(a=>a!==null):p.bc!=='free'&&(q.side===p.base||p.bc==='stroke'&&q.side<2)
 if(held&&p.flange&&q.side===0)held=state.ends[0].includes(q.nodes[0])
 const driven=p.bc==='pin'&&q.side===1-p.base
 const loaded=q.side===p.loads[sel]?.side&&(p.loads[sel].type!=='bearing'||state.applied[sel].pressure.get(q)>0)
 if(driven&&!loaded)return q.nodes.some(i=>state.pressure?.[i]>0)?5:0
 return (held?1:0)+(loaded?2:0)
}
const toWorld=([x,y,z])=>[x-spanLength()/2,z,-y]
// Share the four vertices within each quad. Neighboring quads must keep
// distinct values for discontinuous element stresses and region assignments.
function surfaceTopology(m){
 const edgeMap=new Map()
 const facets=m.Q.map(q=>{
  const border=[0,0,0,0],n=normalize(q.areaVec)
  q.nodes.forEach((a,j)=>{
   const b=q.nodes[(j+1)%4],key=Math.min(a,b)*m.X.length+Math.max(a,b),other=edgeMap.get(key)
   if(!other){border[j]=1;edgeMap.set(key,{n,border,j})}
   else border[j]=other.border[other.j]=+(dot(n,other.n)<.865)
  })
  return {q,border}
 })
 if(program){
  const attr=new Uint8Array(facets.length*24),indices=new Uint32Array(facets.length*6)
  facets.forEach(({q,border},i)=>{
   const k=i*4
   indices.set([k,k+1,k+2,k+2,k+3,k],6*i)
   for(let j=0;j<4;j++){
    const offset=(k+j)*6
    attr[offset]=+(j===1||j===2);attr[offset+1]=+(j>=2)
    attr.set(border,offset+2);attr[offset+2]+=2*q.side
   }
  })
  gl.bindBuffer(gl.ARRAY_BUFFER,topologyBuffer)
  gl.bufferData(gl.ARRAY_BUFFER,attr,gl.STATIC_DRAW)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW)
 }
 return facets
}
function surfaceField(m,facets,field,smooth,component,showExtents=true){
 let vals=[],lo=Infinity,hi=-Infinity,L,H,rawPeak=state.smax
 if(field){
  if(field===1)vals=m.H.map(cell=>cell.map(j=>norm(state.U[j])))
  else if(field===3){
   const surface=m.Q.filter(q=>q.side===boreSide())
   const facePressure=state.applied[bearingId()]?.pressure
   vals=m.H.map(()=>Array(8).fill(NaN))
   for(const q of surface)for(const i of q.nodes){
    vals[q.elem][m.H[q.elem].indexOf(i)]=p.bc==='pin'?state.pressure[i]:facePressure.get(q)
   }
  }
  else{
   const extreme=(a,b)=>Math.abs(b)>Math.abs(a)?b:a
   const peaks=m.H.map((_,e)=>A(8,q=>{
    const j=e*8+q
    return component==='vm'?state.vm[j]:stressValue(state.samples.subarray(8*j,8*j+6),component)
   }).reduce(extreme))
   rawPeak=peaks.reduce(extreme)
   vals=smooth?recover(state,component):peaks.map(v=>Array(8).fill(v))
  }
  vals.forEach((a,e)=>a.forEach((x,j)=>{
   if(x<lo){lo=x;L=[e,m.H[e][j]]}
   if(x>hi){hi=x;H=[e,m.H[e][j]]}
  }))
  const u=field===1?' mm':' MPa'
  if(showExtents)$('extents').innerHTML=prop('Minimum',fmt(lo)+u)+prop('Maximum',fmt(hi)+u)+prop(field!==2?'Sampled Mises peak':component==='vm'?'Sampled stress peak':'Sampled peak |σ|¹',fmt(rawPeak)+' MPa')+prop('Elastic energy',fmt(state.energy/1e3)+' J')+(field===2&&component!=='vm'?'<small>¹ Largest magnitude, reported with its sign. Element peak uses the same rule.</small>':'')
 }
 const constant=hi-lo<=Math.max(Math.abs(lo),Math.abs(hi),1e-10)*1e-8
 for(const f of facets){
  const q=f.q
  f.tint=q.nodes.map(i=>!field?-setupId(q)-1:field===3&&q.side!==boreSide()?-1:constant?0:(vals[q.elem][m.H[q.elem].indexOf(i)]-lo)/(hi-lo))
 }
 return {field,smooth,lo,hi,L,H,constant}
}
function surfaceMagnification(field,scale){
 return !field?0:scale==='auto'?state.dmax>1e-12?Math.min(500,6/state.dmax):1:+scale
}
globalThis.GFEMPrintSources.lab=()=>{
 if(!state)throw Error('Choose a valid case in Static Structural first.')
 const {m}=state
 const stress=!state.vm||state.blocked?null:m.Q.map(q=>Math.max(...state.vm.slice(q.elem*8,q.elem*8+8)))
 return {name:part(),vertices:m.X,faces:m.Q.map(q=>q.nodes),stress,
  tensors:stress&&state.samples?state.vm.map((_,i)=>Array.from(state.samples.slice(8*i,8*i+6))):null}
}
if(globalThis.GFEMSources)GFEMSources.lab=()=>{
 if(!state)return null
 const id=state.blocked?0:+$('field').value
 const {m,U}=state,facets=m.Q.map(q=>({q})),smooth=$('recovery').value==='avg'
 const {lo,hi}=surfaceField(m,facets,id,smooth,$('stressOutput').value,false)
 const factor=surfaceMagnification(id,$('magnify').value)
 const triangles=GFEMSkin(m.X,m.Q.map(q=>q.nodes),(_,i,j)=>facets[i].tint[j],U,factor)
 const field=['Geometry','Displacement magnitude',$('stressOutput').selectedOptions[0].textContent,
  p.bc==='pin'?'Pin contact pressure':'Bearing pressure'][id]
 return {title:'Static Structural · '+part(),field,unit:id>1?'MPa':id?'mm':'',lo:id?lo:0,hi:id?hi:0,
  factor,frames:1,frame:0,closed:true,get:()=>({triangles}),
  note:id===2?smooth?'Nodal average':'Element peak':id?'Static solution':'Undeformed geometry'}
}
function scene(field){
 const smooth=$('recovery').value==='avg',scale=$('magnify').value
 const component=$('stressOutput').value
 const tag=[tab,sel,field,smooth,component].join('/')
 const {m}=state
 const mag=surfaceMagnification(field,scale)
 const prev=sceneCache?.model===state?sceneCache:null
 const sameField=prev?.tag===tag
 if(sameField&&prev.mag===mag)return prev
 const points=prev?.mag===mag?prev.points:m.X.map((v,i)=>toWorld(mag?add(v,mul(state.U[i],mag)):v))
 const facets=prev?.facets??surfaceTopology(m)
 if(!sameField)sceneCache={tag,model:state,facets,...surfaceField(m,facets,field,smooth,component)}
 if(program){
  const verts=prev?.verts??new Float32Array(facets.length*16)
  let k=0
  for(const {q,tint} of facets)for(let j=0;j<4;j++){
   verts.set(points[q.nodes[j]],k);verts[k+3]=tint[j];k+=4
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer)
  if(prev)gl.bufferSubData(gl.ARRAY_BUFFER,0,verts)
  else gl.bufferData(gl.ARRAY_BUFFER,verts,gl.DYNAMIC_DRAW)
  sceneCache.verts=verts
 }
 return Object.assign(sceneCache,{points,mag})
}
function polygon(arr){
 const path=new Path2D()
 arr.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y))
 path.closePath()
 return path
}
function line2(a,b,color,width=1){
 ctx.beginPath();ctx.moveTo(...a.slice(0,2));ctx.lineTo(...b.slice(0,2))
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
}
function arrow(a,b,c,halo=false){
 const t=Math.atan2(b[1]-a[1],b[0]-a[0])
 const head=polygon([b,...[-.38,.38].map(r=>[b[0]-10*Math.cos(t+r),b[1]-10*Math.sin(t+r)])])
 if(halo){
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round'
  line2(a,b,'#ffffffe0',5);ctx.lineWidth=3;ctx.stroke(head);ctx.restore()
 }
 line2(a,b,c,2.5)
 ctx.fillStyle=c;ctx.fill(head)
}
function lettering(str,x,y,font='12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif',color='#192f47',align='left',halo=false){
 ctx.font=font;ctx.textAlign=align
 if(halo){ctx.lineWidth=3;ctx.strokeStyle='#f5faffbd';ctx.strokeText(str,x,y)}
 ctx.fillStyle=color;ctx.fillText(str,x,y)
}
function paint(){
 if($('lab').hidden)return
 const [w,h,d]=size(canvas,ctx);ctx.scale(d,d);cubeFaces=[]
 if(gpu.width!==canvas.width||gpu.height!==canvas.height)size(gpu)
 if(program){gl.viewport(0,0,gpu.width,gpu.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)}
 for(const name of ['probe','rotate','pan','mesh','edges','extrema']){
  const active=interaction===name||flags[name]||name==='mesh'&&tab==='mesh'
  $('v_'+name).classList.toggle('active',!!active);$('v_'+name).setAttribute('aria-pressed',!!active)
 }
 canvas.style.cursor=interaction==='pan'?'move':interaction==='probe'?'crosshair':'grab'
 if(!state||w<2||h<2){sceneCache=null;$('hint').textContent='Check the model inputs';return}
 const field=+$('field').value,sc=scene(field)
 const {facets,points}=sc,meshOn=flags.mesh||tab==='mesh'
 const eye=[Math.sin(angle)*Math.cos(elev),Math.sin(elev),Math.cos(angle)*Math.cos(elev)]
 const fw=mul(eye,-1),rt=normalize(cross(fw,[0,1,0])),up=cross(rt,fw)
 const xy=a=>[dot(rt,a),-dot(up,a),dot(fw,a)]
 const bounds=partFit.measure(points,rt,up)
 const pivot=xy(bounds.center)
 const compact=w<540||h<340
 const pad=compact?62:Math.min(142,w*.15)
 const s=zoom*Math.min(Math.max(10,w-pad-(compact?24:78))/bounds.width,Math.max(10,h-(compact?90:115))/bounds.height)
 partCenterX=(w+pad*.48)/2
 const cx=partCenterX+pan[0]-s*pivot[0],cy=h/2+pan[1]-s*pivot[1]
 // The GPU projects the mesh. Only overlays, picking and software preview
 // need screen positions on the CPU. Memoize those on demand for this frame.
 const screen=[]
 projectNode=i=>{
  if(screen[i])return screen[i]
  const a=xy(points[i])
  a[0]=cx+a[0]*s;a[1]=cy+a[1]*s
  return screen[i]=a
 }
 const direction=([x,y,z])=>xy([x,z,-y])
 if(program){
  gl.uniform1f(loc.depth,Math.max(400,spanLength()*2,(p.flange?.outer??p.shaft?.outer??120)*2,(state.dmax||0)*3*sc.mag))
  gl.uniform3fv(loc.eye,eye);gl.uniform2f(loc.scale,2*s/w,2*s/h)
  gl.uniform2f(loc.offset,2*cx/w-1,1-2*cy/h)
  gl.uniform3f(loc.style,+flags.edges,+meshOn,+$('bands').value)
  gl.uniform1i(loc.candidate,candidate)
  gl.uniform1f(loc.dpr,d);gl.drawElements(gl.TRIANGLES,facets.length*6,gl.UNSIGNED_INT,0)
 }else{
  let sorted=facets.map(f=>({...f,arr:f.q.nodes.map(i=>projectNode(i))}))
  sorted.sort((a,b)=>sum(b.arr)[2]-sum(a.arr)[2])
  for(let {q,tint,arr,border} of sorted){
   const n=tint.reduce((a,b)=>a+b)/4,path=polygon(arr)
   ctx.fillStyle=ctx.strokeStyle=candidate===q.side?'#f1c83e':n<0?setupColors[-1-n]:palette[Math.min(8,Math.floor(n*9))]
   ctx.lineWidth=1;ctx.fill(path);ctx.stroke(path)
   border.forEach((v,j)=>{if(meshOn||flags.edges&&v)line2(arr[j],arr[(j+1)%4],'#21374a',.85)})
  }
 }
 if(!field&&!['mat','mesh','geo'].includes(tab))drawLoads(direction)
 guide(sc,w,h,compact)
 orientation(w,h,direction,compact)
 ruler(w,h,s,compact)
 if(field&&flags.extrema){
  for(const [isMax,[e,j]] of [[false,sc.L],[true,sc.H]]){
   const at=field===2&&!sc.smooth?mul(sum(state.m.H[e].map(i=>projectNode(i))),.125):projectNode(j)
   marker(at,isMax?'Max':'Min',isMax?'#c32a19':'#1459b7',w,h)
  }
 }
 if(field&&probeHit){
  const {q,i}=probeHit
  const line=polygon(q.nodes.map(j=>projectNode(j)))
  ctx.strokeStyle='white';ctx.lineWidth=4;ctx.stroke(line)
  ctx.strokeStyle='#152840';ctx.lineWidth=1.5;ctx.stroke(line)
  marker(projectNode(i),'Node '+(i+1),'#263d58',w,h)
 }
 $('hint').textContent=(!program?'Software preview · ':'')+(field?'Click to probe   ·   Drag to '+(interaction==='pan'?'pan':'orbit'):tab==='force'?'Click to assign the active load':tab==='bc'?'Click to select a support region':'Drag to orbit   ·   Scroll to zoom')
}
function drawLoads(direction){
 const l=p.loads[sel]
 if(!l?.val){
  if(p.bc==='pin'&&state.active){
   const nodes=state.ends[1-p.base].filter(i=>state.pressure[i]>1e-9)
   paintArrows(nodes.map(i=>[projectNode(i),state.R[i]]),direction)
  }
  return
 }
 let list=l.type==='remote'||l.type==='couple'?state.applied[sel].f.flatMap((v,i)=>norm(v)>1e-10?[[projectNode(i),v]]:[]):
 state.m.Q.filter(q=>q.side===l.side&&(l.type!=='bearing'||state.applied[sel].pressure.get(q)>0)).map(q=>[mul(sum(q.nodes.map(i=>projectNode(i))),.25),l.type==='bearing'?mul(q.areaVec,-1):l.type==='pressure'?mul(q.areaVec,-l.val):mul(axis(l.dir),l.val)])
 paintArrows(list,direction)
}
function paintArrows(list,direction){
 const drawn=[]
 for(const [a,v] of list.sort((a,b)=>a[0][2]-b[0][2])){
  if(drawn.some(b=>Math.hypot(b[0]-a[0],b[1]-a[1])<32))continue
  const dir=direction(normalize(v)),b=sub(a,mul(dir,35))
  if(Math.hypot(dir[0],dir[1])<.12){lettering(dir[2]>0?'⊗':'⊙',a[0],a[1],'bold 18px Arial','#ab2314','center',true)}
  else arrow(b,a,'#c62817',true)
  drawn.push(a);if(drawn.length>=48)break
 }
}

function guide(sc,w,h,compact){
 const {field,mag,constant,lo,hi,smooth}=sc,x=compact?10:24
 const u=field>=2?'MPa':'mm',f='12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif'
 const note=(val,y,style)=>lettering(val,x,y,style||f,'#14293e','left',zoom>1.05||pan.some(Boolean))
 note(field===3?p.bc==='pin'?'Pin contact pressure':'Bearing pressure':field===2?titles.stress:field?'Total deformation':titles[tab],compact?20:31,'600 15px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif')
 if(!field){
  let setup=tab==='mat'?[['Primary',4],...(p.tip?[['Secondary',5]]:[])]:['mesh','geo'].includes(tab)?[]:[['Support',1],...(p.loads[sel]?[['Active load',2],['Overlap',3]]:[]),...(p.bc==='pin'?[['Contact faces',5]]:[])]
  setup.forEach(([str,i],j)=>{let y=52+20*j;ctx.fillStyle=setupColors[i];ctx.fillRect(x,y-10,12,10);lettering(str,x+19,y)})
  if(!setup.length)note(part()+(p.hexI?'   ·   Hex8I':'   ·   Hex8'),52)
  if(setup.length&&p.loads[sel]&&tab!=='mat'){
   let l=p.loads[sel]
   note(label[l.side]+'  ·  '+fmt(l.val)+' '+unit(l.type),59+setup.length*20)
  }
  return
 }
 const mode=field===3?p.bc==='pin'?'Nodal pressure':'Load '+(bearingId()+1)+' · facet':field===2?smooth?'Nodal average':'Element peak':'Nodal magnitude'
 const component=$('stressOutput').value
 note((field===3?label[boreSide()]:field===2?component==='vm'?'von Mises':!smooth?'Signed |σ| peak':'Stress':'Magnitude')+'  ('+u+')',compact?38:52)
 if(!compact)note(mode+'   ·   '+(mag?'Scale ×'+fmt(mag):'Undeformed'),70)
 else note(mode+'  ×'+fmt(mag),55)
 const discrete=!program||+$('bands').value>0
 const y=compact?72:94,bh=constant?13:Math.max(40,Math.min(242,compact?h*.4:h*.41)),bw=compact?13:19
 const bar=ctx.createLinearGradient(0,y+bh,0,y)
 palette.forEach((col,i)=>{if(discrete){bar.addColorStop(i/9,col);bar.addColorStop((i+1)/9,col)}else bar.addColorStop(i/8,col)})
 ctx.fillStyle=constant?palette[0]:bar;ctx.fillRect(x,y,bw,bh)
 ctx.strokeStyle='#364559';ctx.lineWidth=.85;ctx.strokeRect(x,y,bw,bh)
 let n=discrete?9:8;if(bh<155)n=discrete?3:4
 for(let j=0;j<=(constant?0:n);j++){
  const yy=y+bh*j/n,v=hi-(hi-lo)*j/n
  line2([x+bw,yy],[x+bw+5,yy],'#34485f')
  const end=j===0||j===n
  lettering((Math.abs(v)<1e-10?'0':String(+v.toPrecision(compact?3:5)))+(end&&!compact&&!constant?(j?'  Min':'  Max'):''),x+bw+9,yy+4,(end?'600 ':'')+(compact?'11':'13')+'px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif','#122a43','left',true)
 }
}
function marker(a,text,c,w,h){
 const width=text.length*7+12,x=Math.max(0,Math.min(w-width,a[0]+15)),y=Math.max(2,Math.min(h-20,a[1]-30))
 line2(a,[x,y+15],c,1.5)
 ctx.fillStyle=c;ctx.beginPath();ctx.arc(a[0],a[1],3.7,0,2*Math.PI);ctx.fill()
 ctx.strokeStyle='white';ctx.lineWidth=1;ctx.stroke()
 ctx.fillRect(x,y,width,19);lettering(text,x+width/2,y+13,'600 12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif','white','center')
}
function ruler(w,h,scale,compact){
 const target=Math.min(w*.3,245)/scale,order=10**Math.floor(Math.log10(target))
 const dist=order*[10,5,4,2,1].find(v=>order*v<=target*1.001)
 const width=dist*scale,x=(w-width)/2,y=h-19
 ctx.fillStyle='white';ctx.fillRect(x,y,width,6)
 ctx.fillStyle='#243347';for(const i of [0,2])ctx.fillRect(x+i*width/4,y,width/4,6)
 ctx.strokeStyle='#243347';ctx.lineWidth=.8;ctx.strokeRect(x,y,width,6)
 for(const i of [0,.5,1])lettering(fmt(i*dist)+(i===1?' mm':''),x+i*width,y-6,'11px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif','#192f47','center',true)
}
function orientation(w,h,dir,compact){
 let D=compact?25:43,center=[w-1.8*D,h-1.65*D,0]
 const basis=A(3,k=>dir(axis(k)))
 for(const k of [0,1,2]){
  let q=basis[k],col=['#ba261e','#197b35','#124aba'][k]
  if(Math.hypot(q[0],q[1])<.12)continue
  arrow(center,add(center,mul(q,D)),col)
  const [x,y]=add(center,mul(q,D+13));lettering('XYZ'[k],x,y+4,'bold 13px Arial',col,'center',true)
 }
 ctx.fillStyle='#3b526a';ctx.beginPath();ctx.arc(...center.slice(0,2),4,0,2*Math.PI);ctx.fill()
 const a=[w-(compact?42:56),compact?40:52,0],len=compact?16:24
 const draw=v=>add(a,mul(v,len))
 for(let k=0;k<3;k++){
  const positive=basis[k][2]<0,normal=mul(basis[k],positive?1:-1)
  if(Math.abs(normal[2])<.001)continue
  let i=k===0?1:0,j=k===2?1:2
  const vx=mul(basis[i],basis[i][0]>=0?1:-1),vy=mul(basis[j],basis[j][1]>=0?1:-1)
  const name=(positive?['right','back','top']:['left','front','bottom'])[k]
  const path=polygon([[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>draw(add(normal,add(mul(vx,u),mul(vy,v))))))
  cubeFaces.push([path,name])
  ctx.fillStyle=['#bed1e4','#e9f2fc','#fafcff'][k];ctx.strokeStyle='#718ba5';ctx.lineWidth=1;ctx.fill(path);ctx.stroke(path)
  const [tx,ty]=draw(normal)
  ctx.save();ctx.transform(vx[0],vx[1],vy[0],vy[1],tx,ty)
  lettering(name.toUpperCase(),0,3,'600 '+len*.36+'px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif','#324b64','center');ctx.restore()
 }
}
const views={iso:[-.50,.87],top:[0,Math.PI/2-1e-6],bottom:[0,-Math.PI/2+1e-6],front:[0,0],back:[Math.PI,0],left:[-Math.PI/2,0],right:[Math.PI/2,0]}
function resetView(which='iso'){
 partFit.reset()
 ;[angle,elev]=which==='iso'&&p.flange?[1.02,.4]:which==='iso'&&p.shaft?[-.6,.66]:views[which];$('orient').value=which;zoom=1;pan=[0,0]
}
resetView()
function fit(){partFit.reset();zoom=1;pan=[0,0];paint()}
function zoomBy(factor,dx=0,dy=0){
 const z=Math.max(.2,Math.min(18,zoom*factor))
 pan=orthoZoomPan(pan,z/zoom,dx,dy)
 zoom=z;paint()
}
$('v_fit').onclick=fit
$('v_iso').onclick=()=>{resetView();paint()}
$('orient').onchange=e=>{resetView(e.target.value);paint()}
$('v_zoomin').onclick=()=>zoomBy(1.25);$('v_zoomout').onclick=()=>zoomBy(.8)
for(const k of Object.keys(flags))$('v_'+k).onclick=()=>{
 if(k==='mesh'&&tab==='mesh'){flags.mesh=false;focusPane('geo');return}
 if(k==='extrema'&&!+$('field').value)focusPane('stress')
 flags[k]=!flags[k];paint()
}
for(const k of ['pan','rotate','probe'])$('v_'+k).onclick=()=>{
 if(k==='probe'){if(!+$('field').value)focusPane('stress');showDock('probed')}
 else if(dock==='probed'){showDock('');resetProbe()}
 interaction=k;paint()
}
$('probe').onclick=$('v_probe').onclick
for(const id of ['magnify','recovery','bands'])$(id).onchange=paint
function inspect(q,i){
 const sm=state.samples,e=q.elem
 probeHit={q,i}
 const row=(a,t)=>'<tr>'+a.map(x=>'<'+t+'>'+x+'</'+t+'>').join('')+'</tr>'
 let cells=row(['Point','σxx','σyy','σzz','τxy','τyz','τxz','von Mises'],'th')
 for(let j=0;j<8;j++)cells+=row([j+1,...A(7,k=>fmt(sm[e*64+j*8+k]))],'td')
 const pr=p.bc==='pin'&&state.areas[i]>0?'Pin · '+fmt(state.pressure[i])+' MPa':p.bc!=='pin'&&q.side===boreSide()?'Bearing facet · '+fmt(state.applied[bearingId()].pressure.get(q))+' MPa':''
 const xyz=v=>v.map(fmt).join(', ')
 $('probed').innerHTML='<b>Element '+(e+1)+' &nbsp; · &nbsp; Node '+(i+1)+'</b> &emsp; X = ('+xyz(state.m.X[i])+') mm &emsp; U = ('+xyz(state.U[i])+') mm &emsp; '+pr+'<br>Integration-point stresses in MPa<table>'+cells+'</table>'
 showDock('probed');paint()
}
function pick(x,y){
 let best=Infinity,hit
 for(const q of state.m.Q){
  const a=projectNode(q.nodes[0]),c=projectNode(q.nodes[2])
  const rx=x-a[0],ry=y-a[1]
  for(let j=1;j<=3;j+=2){
   const b=projectNode(q.nodes[j])
   const u=j===1?b:c,v=j===1?c:b
   const ux=u[0]-a[0],uy=u[1]-a[1],vx=v[0]-a[0],vy=v[1]-a[1]
   const det=ux*vy-vx*uy
   if(Math.abs(det)<1e-8)continue
   const t=(rx*vy-vx*ry)/det,z=(ry*ux-uy*rx)/det
   if(t< -1e-7||z< -1e-7||t+z>1.0000001)continue
   const d=a[2]+t*(u[2]-a[2])+z*(v[2]-a[2])
   if(d<best){hit=q;best=d}
  }
 }
 return hit
}
const cubeAt=(x,y)=>cubeFaces.find(([path])=>ctx.isPointInPath(path,x*canvas.width/canvas.clientWidth,y*canvas.height/canvas.clientHeight))
function clickView(x,y){
 if(!state)return
 const cube=cubeAt(x,y)
 if(cube){resetView(cube[1]);paint();return}
 const q=pick(x,y)
 if(!q)return
 const side=q.side
 if(+$('field').value){
  const dist=i=>Math.hypot(projectNode(i)[0]-x,projectNode(i)[1]-y)
  inspect(q,q.nodes.reduce((a,b)=>dist(a)<dist(b)?a:b))
 }else if(tab==='force'&&p.loads[sel]&&(p.loads[sel].type!=='bearing'||side<2))update(()=>p.loads[sel].side=side)
 else if(tab==='bc'){
  if(p.bc==='custom'&&side<2){$('hold'+3*side).focus();return}
  if(side>1||p.bc==='free')$('hint').textContent='Select a restraint and choose '+label[0]+' or '+label[1]+'.'
  else update(()=>p.base=side)
 }
}
let drag,pendingFrame,candidate=-1,hoverFrame
function clearHover(){
 cancelAnimationFrame(hoverFrame)
 $('sceneCaption').hidden=true
 if(candidate!==-1){candidate=-1;paint()}
}
function hover(x,y){
 const q=pick(x,y)
 if(!q){clearHover();return}
 const canPick=tab==='bc'?p.bc!=='free'&&q.side<2:!!p.loads[sel]&&(p.loads[sel].type!=='bearing'||q.side<2)
 const target=canPick?q.side:-1
 if(target!==candidate){candidate=target;paint()}
 const tip=$('sceneCaption')
 tip.textContent=label[q.side]+'  ·  '+(canPick?tab==='force'?'Assign load '+(sel+1):p.bc==='custom'?'Edit components':'Set support':tab==='bc'?'Choose a supported region':p.loads[sel]?.type==='bearing'?'Choose a bore':'Add a load first')
 tip.hidden=false
 tip.style.left=Math.max(0,Math.min(canvas.clientWidth-tip.offsetWidth-5,x+13))+'px'
 tip.style.top=Math.max(0,y-35)+'px'
 canvas.style.cursor=canPick?'crosshair':'grab'
}
canvas.onpointerleave=clearHover
canvas.onpointerdown=e=>{
 if(e.button===2)return
 if(document.activeElement?.matches('#detailsBody input'))document.activeElement.blur()
 clearHover()
 canvas.focus({preventScroll:true});e.preventDefault();drag={x:e.clientX,y:e.clientY,angle,elev,pan,moved:false,move:e.shiftKey||e.button===1||interaction==='pan'}
 canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
 if(!canvas.hasPointerCapture(e.pointerId)){
  const x=e.offsetX,y=e.offsetY,cube=cubeAt(x,y)
  if(!cube&&state&&(tab==='bc'||tab==='force')){
   cancelAnimationFrame(hoverFrame)
   hoverFrame=requestAnimationFrame(()=>hover(x,y))
  }else clearHover()
  canvas.style.cursor=cube?'pointer':interaction==='pan'?'move':interaction==='probe'?'crosshair':'grab'
  return
 }
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(!drag.moved&&Math.hypot(dx,dy)<4)return
 drag.moved=true
 if(drag.move)pan=[drag.pan[0]+dx,drag.pan[1]+dy]
 else{
  angle=drag.angle-dx*.008
  elev=Math.max(-1.57079,Math.min(1.57079,drag.elev+dy*.008))
  $('orient').value='user'
 }
 if(!pendingFrame)pendingFrame=requestAnimationFrame(()=>{paint();pendingFrame=null})
}
canvas.onpointerup=e=>{if(drag&&!drag.moved&&e.button===0)clickView(e.offsetX,e.offsetY)}
canvas.onwheel=e=>{
 e.preventDefault();clearHover()
 zoomBy(orthoWheel(e),e.offsetX-partCenterX,e.offsetY-canvas.clientHeight/2)
}
// Keyboard probing reaches every element, including interior cells.
const probedText=()=>$('probed').firstChild?.textContent.replace(/\s+/g,' ')+' · U = ('+state.U[probeHit.i].map(fmt).join(', ')+') mm · Peak von Mises '+fmt(Math.max(...state.vm.slice(probeHit.q.elem*8,probeHit.q.elem*8+8)))+' MPa'
function probeReady(){
 if(!state||state.blocked)return false
 if(!+$('field').value)focusPane('stress')
 return !!projectNode
}
viewInput(canvas,{
 orbit(dx,dy){
  clearHover()
  angle-=dx*.008
  elev=Math.max(-1.57079,Math.min(1.57079,elev+dy*.008))
  $('orient').value='user';paint()
 },
 pan(dx,dy){pan=[pan[0]+dx,pan[1]+dy];paint()},
 zoom(factor,x,y){clearHover();zoomBy(factor,x-partCenterX,y-canvas.clientHeight/2)},
 begin(){if(drag)drag.moved=true},
 probe:{
  count:()=>state&&!state.blocked?state.m.H.length:0,
  current:()=>probeHit?probeHit.q.elem:-1,
  center(){
   if(!probeReady())return
   let x=partCenterX,y=canvas.clientHeight/2,q=pick(x,y)
   if(!q){
    let best=Infinity
    for(const f of state.m.Q){
     const a=projectNode(f.nodes[0]),d=Math.hypot(a[0]-partCenterX,a[1]-canvas.clientHeight/2)
     if(d<best){best=d;q=f;x=a[0];y=a[1]}
    }
   }
   if(!q)return
   const dist=i=>Math.hypot(projectNode(i)[0]-x,projectNode(i)[1]-y)
   inspect(q,q.nodes.reduce((a,b)=>dist(a)<dist(b)?a:b))
   return {index:q.elem,text:probedText()}
  },
  select(e){
   if(!probeReady()||!state.m.H[e])return
   let q,depth=Infinity
   for(const f of state.m.Q)if(f.elem===e&&projectNode(f.nodes[0])[2]<depth){q=f;depth=projectNode(f.nodes[0])[2]}
   q??={elem:e,nodes:state.m.H[e].slice(0,4),side:-1}
   inspect(q,q.nodes[0])
   return probedText()
  }
 }
})
$('image').onclick=()=>{
 paint()
 const out=document.createElement('canvas');out.width=canvas.width;out.height=canvas.height
 const g=out.getContext('2d'),bg=g.createLinearGradient(0,0,0,out.height)
 bg.addColorStop(0,'#cedff2');bg.addColorStop(1,'#fafcff');g.fillStyle=bg;g.fillRect(0,0,out.width,out.height)
 if(program)g.drawImage(gpu,0,0);g.drawImage(canvas,0,0)
 const a=document.createElement('a');a.href=out.toDataURL();a.download=part()+' - '+titles[tab]+'.png';a.click()
}
new ResizeObserver(paint).observe($('view'))


