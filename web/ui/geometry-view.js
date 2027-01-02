;(()=>{
'use strict'
const half=Math.PI/2
const views={Radial:[.49,.24],Iso:[Math.PI/4,Math.asin(1/Math.sqrt(3))],Front:[0,0],Right:[half,0],Top:[0,half]}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const unit=a=>{
 const d=Math.hypot(...a)||1
 return a.map(v=>v/d)
}
const modes=['solid','wireframe','matcap','material','rendered','quality']
// Build connected fans once, before either normal backend runs. Comparing
// every corner to its own face gives each triangle a different neighborhood
// on a curved surface. Only walk across a paired, consistently wound edge.
function smoothFans(points,triangles,normals,faceObjects){
 const ids=new Int32Array(points.length),weld=new Map()
 for(let i=0;i<points.length;i++){
  const key=points[i].join(',')
  if(!weld.has(key))weld.set(key,weld.size)
  ids[i]=weld.get(key)
 }
 const count=3*triangles.length,parent=new Int32Array(count),edges=new Map()
 const next=i=>i%3===2?i-2:i+1
 const vertex=i=>ids[triangles[Math.floor(i/3)][i%3]]
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 function join(i,j){parent[root(i)]=root(j)}
 // A third incident face makes the edge non-manifold. Never smooth across it.
 const paired=new Int32Array(count).fill(-1)
 for(let i=0;i<count;i++){
  parent[i]=i
  const a=vertex(i),b=vertex(next(i))
  const key=Math.min(a,b)*points.length+Math.max(a,b)
  const first=edges.get(key)
  if(first===undefined)edges.set(key,i)
  else paired[first]=paired[first]===-1?i:-2
 }
 // Leave a margin below 45 degrees so inscribed chamfers stay crisp.
 const crease=Math.cos(40*Math.PI/180)
 for(let i=0;i<count;i++){
  const j=paired[i]
  if(j<0||vertex(i)!==vertex(next(j))||vertex(j)!==vertex(next(i)))continue
  const f=Math.floor(i/3),g=Math.floor(j/3)
  if(faceObjects[f]!==faceObjects[g]||dot(normals[f],normals[g])<=crease)continue
  join(i,next(j));join(next(i),j)
 }
 const groups=new Map()
 for(let i=0;i<count;i++){
  const key=root(i)
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(i)
 }
 return groups
}
function prepare({vertices=[],triangles=[],lines=[],gradients=[],cornerNormals=[],faceStyles=[],faceObjects=[]},defer=false){
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
 for(const p of vertices)for(let i=0;i<3;i++){
  lo[i]=Math.min(lo[i],p[i])
  hi[i]=Math.max(hi[i],p[i])
 }
 const center=lo.map((x,i)=>vertices.length?(x+hi[i])/2:0)
 const size=Math.max(0,...hi.map((x,i)=>x-lo[i]))||1
 const points=vertices.map(p=>p.map((x,i)=>(x-center[i])/size))
 const count=triangles.length*3
 const data=new Float32Array((count+lines.length*2)*11)
 // Join coincident corners in triangle soups, keeping a separate normal across creases.
 const metrics=count?GFEMStudioCompute.surface(vertices,triangles):null
 const quality=new Float32Array(count+lines.length*2),corners=new Float32Array(count*4)
 const normals=[]
 let cursor=0,minQuality=1,area=0
 for(const face of triangles){
  const index=normals.length*5
  const normal=[metrics[index],metrics[index+1],metrics[index+2]]
  area+=metrics[index+3]
  minQuality=Math.min(minQuality,metrics[index+4])
  normals.push(normal)
  for(let k=0;k<3;k++){
   const i=face[k]
   // Weight by corner angle so thin triangles don't distort glossy highlights.
   const a=points[i],b=points[face[(k+1)%3]],c=points[face[(k+2)%3]]
   const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2]
   const u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2]
   const weight=Math.atan2(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u),x*u+y*v+z*w)
   quality[cursor]=metrics[index+4]
   corners.set(normal,4*cursor)
   corners[4*cursor+3]=weight
   cursor++
  }
 }
 const groups=smoothFans(vertices,triangles,normals,faceObjects)
 let offset=0
 const fixed=new Uint8Array(count)
 triangles.forEach((face,index)=>{
  const n=normals[index],style=faceStyles[index]
  const rgb=parseInt(style?.color?.slice(1)||'649ab4',16)
  const material=[(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255,style?.metallic??.18,style?.roughness??.36]
  // Crease triangles carry their own normals. Previews clear gradients to drop both.
  const split=gradients.length?cornerNormals[index]:null
  for(let k=0;k<3;k++){
   const i=face[k]
   data.set(points[i],offset)
   const gradient=split?unit(split[k]):gradients[i]&&unit(gradients[i])
   const analytic=gradient&&(split||dot(gradient,n)>.707107)
   fixed[offset/11]=analytic?1:0
   data.set(analytic?gradient:n,offset+3)
   data.set(material,offset+6)
   offset+=11
  }
 })
 function applyNormals(computed){
  for(const group of groups.values()){
   let n
   if(computed&&group.length<=128){
    const base=4*group[0]
    n=computed.subarray(base,base+3)
   }else{
    let x=0,y=0,z=0
    for(const id of group){
     const m=normals[Math.floor(id/3)],weight=corners[4*id+3]
     x+=m[0]*weight;y+=m[1]*weight;z+=m[2]*weight
    }
    n=unit([x,y,z])
   }
   for(const id of group){
    if(!fixed[id]&&dot(n,normals[Math.floor(id/3)])>0)data.set(n,id*11+3)
   }
  }
 }
 if(!defer)applyNormals()
 for(const line of lines)for(const i of line){
  data.set(points[i],offset)
  offset+=11
 }
 return {points,data,count,quality,minQuality,area,job:defer&&count?{applyNormals,corners,groups}:null,triangles,lines,normals,center,size,faceStyles,floor:vertices.length?(lo[2]-center[2])/size:0}
}
function renderer(gl){
 const program=gl.createProgram(),buffer=gl.createBuffer()
 function compile(type,source){
  const shader=gl.createShader(type)
  gl.shaderSource(shader,source)
  gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
  gl.attachShader(program,shader)
  gl.deleteShader(shader)
 }
 compile(gl.VERTEX_SHADER,`#version 300 es
 layout(location=4) in float quality;
 flat out float score;
 layout(location=0) in vec3 position;
 layout(location=1) in vec3 normal;
 layout(location=2) in vec3 albedo;
 layout(location=3) in vec2 finish;
 uniform ivec2 picked;
 flat out float selected;
 flat out vec3 paint;
 flat out vec2 surface;
 uniform int pass;
 uniform float floorZ;
 out vec2 uv;
 uniform mat3 basis;
 uniform vec4 frame;
 out vec3 N;
 out vec3 corner;
 void main(){
  selected=gl_VertexID>=picked.x && gl_VertexID<picked.y ? 1. : 0.;
  score=quality;
  paint=albedo;
  surface=finish;
  // Cache the footprint from above. A slight shear offsets the elevated parts.
  vec2 footprint=position.xy+vec2(.20,.08)*(position.z-floorZ);
  vec3 pos=position;
  if(pass==2){
   uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
   pos=vec3(uv*2.-1.,floorZ);
  }
  vec3 p=pos*basis;
  gl_Position=vec4(p.xy*frame.xy+frame.zw,-p.z,1.);
  if(pass==1)gl_Position=vec4(footprint,0.,1.);
  N=normal*basis;
  corner=vec3(0.);
  corner[gl_VertexID%3]=1.;
 }`)
 compile(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 in vec3 N;
 in vec3 corner;
 flat in float selected;
 flat in vec3 paint;
 flat in float score;
 flat in vec2 surface;
 in vec2 uv;
 uniform highp int mode,pass;
 uniform float wire;
 uniform bool line,hasHall;
 uniform sampler2D hall,shadow;
 out vec4 color;
 const vec3 V=vec3(0,0,1);
 // GGX with correlated Smith visibility and Schlick Fresnel.
 vec3 light(vec3 n,vec3 l,vec3 diffuse,vec3 f0,float rough){
  vec3 h=normalize(l+V);
  float nl=max(dot(n,l),0.),nv=max(n.z,.001),nh=max(dot(n,h),0.);
  float a=rough*rough,a2=a*a,t=nh*nh*(a2-1.)+1.;
  float D=a2/(3.141593*t*t);
  float vis=.5/max(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2),.0001);
  vec3 F=mix(f0,vec3(1.),pow(clamp(1.-h.z,0.,1.),5.));
  return nl*((1.-F)*diffuse*.31831+F*D*vis);
 }
 vec3 studio(vec3 r,float rough){
  float blur=rough*rough;
  vec3 env=mix(vec3(.065,.084,.12),vec3(.85,.92,1.),smoothstep(-.35,.9,r.y));
  env+=vec3(2.8)*smoothstep(.88-.45*blur,.98, dot(r,normalize(vec3(-.8,.6,.3))));
  env+=vec3(1.6)*smoothstep(.94-.42*blur,.99, dot(r,normalize(vec3(.9,.25,-.3))));
  if(mode==4 && hasHall){
   vec2 coord=vec2(.414+atan(r.x,abs(r.z)<1.e-7?1.e-7:-r.z)*.159155,.5+asin(clamp(r.y,-1.,1.))*.31831);
   env=env*.42+textureLod(hall,coord,log2(1.+255.*blur)).rgb*.76;
  }
  return env;
 }
 void main(){
  if(pass==1){color=vec4(1.);return;}
  if(pass==2){
   float a=.18*textureLod(shadow,uv,4.6).r+.11*textureLod(shadow,uv,5.9).r;
   color=vec4(vec3(.05,.085,.14)*a,a);
   return;
  }
  if(line){color=vec4(.045,.37,.49,1.);return;}
  // Orient the whole facet together. Flipping an interpolated normal
  // per pixel draws a bright triangular seam across grazing silhouettes.
  vec3 n=gl_FrontFacing?N:-N;
  n=normalize(vec3(n.xy,max(n.z,.0001)));
  float metal=mode>=3?clamp(surface.x,0.,1.):mode==2?.72:.13;
  float rough=mode>=3?clamp(surface.y,.08,1.):mode==2?.29:.45;
  vec3 base=mode>=3?pow(paint,vec3(2.2)):mode==2?vec3(.86,.305,.145):vec3(.124,.363,.52);
  vec3 diffuse=base*(1.-metal),f0=mix(vec3(.04),base,metal);
  float rim=pow(max(0.,1.-n.z),4.);
  vec3 c=diffuse*mix(vec3(.12,.145,.19),vec3(.52,.56,.63),n.y*.5+.5);
  c+=studio(reflect(-V,n),rough)*mix(f0,vec3(1.-rough*.62),rim)*(1.-.5*rough);
  float spread=max(.31,rough);
  c+=vec3(2.9,2.76,2.62)*light(n,normalize(vec3(-.6,.78,.65)),diffuse,f0,spread);
  c+=vec3(.98,1.18,1.5)*light(n,normalize(vec3(.9,.22,.35)),diffuse,f0,max(.46,rough));
  c+=vec3(2.,2.22,2.5)*light(n,normalize(vec3(.4,.72,-.58)),diffuse,f0,spread);
  c=pow(c*(1.+.14*c)/(1.+c),vec3(.45455));
  vec3 d=corner/max(fwidth(corner),vec3(.000001));
  float edge=1.-smoothstep(0.,max(1.,wire),min(d.x,min(d.y,d.z)));
  if(mode==1)c=mix(vec3(.72,.82,.88),vec3(.94,.97,.99),n.z);
  if(mode==5){
   c=mix(vec3(.82,.12,.12),vec3(1.,.76,.24),smoothstep(0.,.4,score));
   c=mix(c,vec3(.06,.58,.53),smoothstep(.4,1.,score))*(.78+.22*n.z);
  }
  if(selected>.5)c=mix(c,vec3(.12,.82,1.),.18+.72*pow(1.-abs(n.z),2.));
  color=vec4(mix(c,vec3(.02,.12,.18),wire>0. ? .87*edge : 0.),1.);
 }`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
 for(let i=0;i<4;i++){
  gl.enableVertexAttribArray(i)
  gl.vertexAttribPointer(i,i===3?2:3,gl.FLOAT,false,44,i*12)
 }
 const scores=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,scores)
 gl.enableVertexAttribArray(4)
 gl.vertexAttribPointer(4,1,gl.FLOAT,false,4,0)
 gl.enable(gl.DEPTH_TEST)
 gl.depthFunc(gl.LEQUAL)
 const loc=name=>gl.getUniformLocation(program,name)
 const basis=loc('basis'),frame=loc('frame'),wire=loc('wire'),line=loc('line')
 const pass=loc('pass'),mode=loc('mode'),floorZ=loc('floorZ')
 const target=gl.TEXTURE_2D
 let env,shadow,fbo,dirty=true
 gl.uniform1i(loc('shadow'),1)
 function footprint(count){
  gl.activeTexture(gl.TEXTURE1)
  if(!shadow){
   shadow=gl.createTexture()
   gl.bindTexture(target,shadow)
   gl.texStorage2D(target,10,gl.R8,512,512)
   gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
   gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
   gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
   fbo=gl.createFramebuffer()
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,target,shadow,0)
  }
  gl.bindTexture(target,null)
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
  gl.viewport(0,0,512,512)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform1i(pass,1)
  gl.drawArrays(gl.TRIANGLES,0,count)
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  gl.bindTexture(target,shadow)
  gl.generateMipmap(target)
  gl.activeTexture(gl.TEXTURE0)
  dirty=false
 }
 return {
  upload(data,quality){
   if(quality){
    gl.bindBuffer(gl.ARRAY_BUFFER,scores)
    gl.bufferData(gl.ARRAY_BUFFER,quality,gl.STATIC_DRAW)
    dirty=true
   }
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
   gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
  },
  draw({count,lines,floor},axes,s,x,y,w,h,edges,style,range,pick){
   const rendered=style===4&&count>0
   gl.uniform2i(loc('picked'),pick?3*pick.faceStart:0,pick?3*(pick.faceStart+pick.faceCount):0)
   gl.uniform1f(floorZ,floor)
   if(rendered){
    if(!env&&globalThis.uploadGFEMEnv&&(!globalThis.loadGFEMEnv||gfemEnvBytes)){
     env=uploadGFEMEnv(gl)
     gl.uniform1i(loc('hasHall'),1)
    }
    if(dirty)footprint(count)
   }
   gl.uniform1i(mode,style)
   gl.viewport(0,0,w,h)
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   gl.uniformMatrix3fv(basis,false,axes.flat())
   gl.uniform4f(frame,2*s/w,2*s/h,2*x/w,-2*y/h)
   gl.uniform1f(wire,edges)
   if(!range&&rendered&&axes[2][2]>.001){
    gl.uniform1i(pass,2)
    gl.depthMask(false)
    gl.drawArrays(gl.TRIANGLES,0,3)
    gl.depthMask(true)
   }
   gl.uniform1i(pass,0)
   gl.uniform1i(line,0)
   gl.enable(gl.POLYGON_OFFSET_FILL)
   gl.polygonOffset(1,1)
   gl.drawArrays(gl.TRIANGLES,range?range.faceStart*3:0,range?range.faceCount*3:count)
   gl.disable(gl.POLYGON_OFFSET_FILL)
   gl.uniform1i(line,1)
   gl.drawArrays(gl.LINES,count,lines.length*2)
  },
  dispose(){
   if(env)gl.deleteTexture(env)
   if(shadow)gl.deleteTexture(shadow)
   if(fbo)gl.deleteFramebuffer(fbo)
   gl.deleteBuffer(scores)
   gl.deleteBuffer(buffer)
   gl.useProgram(null)
   gl.deleteProgram(program)
   // Browsers cap live contexts. Free this one now instead of evicting another viewport.
   if(!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
 }
}
function fallback(ctx){
 return {
  upload(){},dispose(){},
  draw({points,triangles,normals,lines,faceStyles,quality},[r,u,f],s,x,y,w,h,edges,style,range){
   ctx.clearRect(0,0,w,h)
   const pts=points.map(p=>[w/2+x+s*dot(p,r),h/2+y-s*dot(p,u),dot(p,f)])
   function path(ids){
    ctx.beginPath()
    for(const i of ids)ctx.lineTo(pts[i][0],pts[i][1])
   }
   const depth=triangles.map(([a,b,c])=>pts[a][2]+pts[b][2]+pts[c][2])
   ctx.strokeStyle='#10394b'
   ctx.lineWidth=edges||.5
   for(const i of depth.map((_,i)=>i).sort((a,b)=>depth[a]-depth[b])){
    if(range&&(i<range.faceStart||i>=range.faceStart+range.faceCount))continue
    const n=normals[i],z=dot(n,f)
    const light=Math.max(0,(-.45*dot(n,r)+.66*dot(n,u)+.55*z)*Math.sign(z))
    ctx.fillStyle=style===5?'hsl('+quality[3*i]*170+',70%,44%)':style===1?'#dce6ee':style>=3&&faceStyles[i]?.color||'hsl('+(style===2?18:198)+',52%,'+(31+36*light)+'%)'
    path(triangles[i])
    ctx.closePath()
    ctx.fill()
    if(edges)ctx.stroke()
   }
   ctx.strokeStyle='#096681'
   ctx.lineWidth=1.5
   for(const line of lines){path(line);ctx.stroke()}
  }
 }
}
globalThis.prepareGeometryView=prepare
globalThis.createGeometryView=function(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true})
 let gpu=gl?renderer(gl):fallback(canvas.getContext('2d'))
 let mesh=prepare({}),[angle,elev]=views.Iso,zoom=1,x=0,y=0,edges=false,style=0,drag,frame=0
 let picked,flashTimer,isolated=null,width=1,height=1,ratio=1,base=1,cx=0,cy=0
 const events=new AbortController()
 const listen=(name,fn)=>canvas.addEventListener(name,fn,{signal:events.signal,passive:false})
 function axes(){
  const a=Math.cos(angle),b=Math.sin(angle),c=Math.cos(elev),d=Math.sin(elev)
  return [[a,b,0],[-b*d,a*d,c],[b*c,-a*c,d]]
 }
 function project(point){
  const [r,u,f]=axes(),s=base*zoom
  const p=point.map((v,i)=>(v-mesh.center[i])/mesh.size)
  return [(width/2+x+(dot(p,r)-cx)*s)/ratio,(height/2+y-(dot(p,u)-cy)*s)/ratio,dot(p,f)]
 }
 function unproject(px,py,depth=0){
  const [r,u,f]=axes(),s=base*zoom
  const a=(px*ratio-width/2-x)/s+cx,b=(height/2+y-py*ratio)/s+cy
  return mesh.center.map((v,i)=>v+mesh.size*(a*r[i]+b*u[i]+depth*f[i]))
 }
 function paint(){
  const basis=axes(),s=base*zoom
  gpu.draw(mesh,basis,s,x-cx*s,y+cy*s,width,height,edges||style===1?ratio:0,style,isolated,picked)
 }
 function draw(){
  frame=0
  if(style===4&&globalThis.loadGFEMEnv&&!gfemEnvBytes)loadGFEMEnv().then(()=>{if(!events.signal.aborted)refresh()},()=>{})
  paint()
  canvas.dispatchEvent(new CustomEvent('geometry-camera'))
 }
 function capture(name){
  // A synchronous OMP capture may precede asynchronous GPU readback.
  if(mesh.job&&!mesh.job.captured){
   mesh.job.applyNormals()
   mesh.job.captured=true
   gpu.upload(mesh.data)
  }
  const saved=[angle,elev,zoom,x,y,cx,cy,base,isolated]
  try{
   isolated=null;picked=null
   ;[angle,elev]=views[name]||views.Iso
   fit(false)
   paint()
   const image=document.createElement('canvas')
   image.width=width;image.height=height
   const ctx=image.getContext('2d')
   ctx.fillStyle='#fff'
   ctx.fillRect(0,0,width,height)
   ctx.drawImage(canvas,0,0)
   return image.toDataURL('image/jpeg',.95)
  }finally{
   ;[angle,elev,zoom,x,y,cx,cy,base,isolated]=saved
   paint()
  }
 }
 function refresh(){if(!frame)frame=requestAnimationFrame(draw)}
 function fit(redraw=true){
  const [r,u]=axes()
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
  for(const p of isolated?mesh.points.slice(isolated.start,isolated.start+isolated.count):mesh.points){
   const a=dot(p,r),b=dot(p,u)
   left=Math.min(left,a);right=Math.max(right,a)
   bottom=Math.min(bottom,b);top=Math.max(top,b)
  }
  cx=mesh.points.length?(left+right)/2:0
  cy=mesh.points.length?(bottom+top)/2:0
  base=.84*Math.min(width/Math.max(.0001,right-left),height/Math.max(.0001,top-bottom))
  zoom=1;x=y=0
  if(redraw)refresh()
 }
 function resize(){
  ratio=Math.min(2,window.devicePixelRatio||1)
  const w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio))
  if(w===width&&h===height)return
  canvas.width=width=w
  canvas.height=height=h
  fit()
 }
 listen('pointerdown',e=>{
  if(drag||e.button>1)return
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button===1}
 })
 listen('lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null})
 listen('pointermove',e=>{
  if(drag?.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  drag.x=e.clientX;drag.y=e.clientY
  if(drag.pan||e.shiftKey){x+=dx*ratio;y+=dy*ratio}
  else{
   angle-=dx*.009
   elev=Math.max(-half,Math.min(half,elev+dy*.009))
  }
  refresh()
 })
 function zoomBy(factor,px,py){
  const old=zoom
  zoom=Math.max(.02,Math.min(100,old*factor))
  x+=(px*ratio-width/2-x)*(1-zoom/old)
  y+=(py*ratio-height/2-y)*(1-zoom/old)
  refresh()
 }
 listen('wheel',e=>{
  e.preventDefault()
  zoomBy(Math.exp(-e.deltaY*(e.deltaMode ? .04 : .0015)),e.offsetX,e.offsetY)
 })
 if(typeof viewInput==='function')viewInput(canvas,{
  signal:events.signal,
  // Edit and sculpt strokes own single touches on this canvas.
  touch:()=>!['edit','sculpt'].includes(canvas.closest('#geometry')?.querySelector('#geoTool')?.value),
  orbit(dx,dy){angle-=dx*.009;elev=Math.max(-half,Math.min(half,elev+dy*.009));refresh()},
  pan(dx,dy){x+=dx*ratio;y+=dy*ratio;refresh()},
  zoom:zoomBy,
  begin(){
   // Releasing capture also drops a pending selection click.
   if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id)
   drag=null
  }
 })
 listen('webglcontextlost',e=>e.preventDefault())
 listen('webglcontextrestored',()=>{gpu=renderer(gl);gpu.upload(mesh.data,mesh.quality);refresh()})
 // Undo and redo revisit the same immutable meshes. Retain a few prepared views.
 const prepared=new Map()
 function remember(value,view){
  prepared.set(value,view)
  let total=0
  for(const v of prepared.values())total+=v.count
  for(const [key,v] of prepared){
   if(key===value||prepared.size<=6&&total<=900000)break
   prepared.delete(key);total-=v.count
  }
 }
 const observer=new ResizeObserver(resize)
 observer.observe(canvas)
 const touch=canvas.style.touchAction
 canvas.style.touchAction='none'
 resize()
 return {
  set(value,keepCamera=false,reuse=false){
   picked=null
   const old=mesh
   const useGPU=!!gl&&GFEMStudioCompute.available()
   const cached=reuse&&value&&prepared.get(value)
   mesh=cached||prepare(value||{},useGPU)
   if(reuse&&value&&!cached)remember(value,mesh)
   gpu.upload(mesh.data,mesh.quality)
   const target=mesh
   function report(path){
    target.path=path
    canvas.dataset.graphics=gl?'WebGL2':'Canvas 2D'
    canvas.dataset.compute=path
    canvas.dispatchEvent(new CustomEvent('studio-backend',{detail:{path,graphics:canvas.dataset.graphics,area:target.area,minQuality:target.minQuality}}))
   }
   if(target.job){
    report('Pending')
    const current=()=>target===mesh&&!events.signal.aborted
    const {corners,groups,applyNormals}=target.job
    GFEMStudioCompute.smooth(corners,groups,current).then(result=>{
     if(!current())return
     applyNormals(result)
     target.job=null
     if(!gl.isContextLost())gpu.upload(target.data)
     report(result?'WebGPU':'CPU')
     refresh()
    })
   }else report(cached?cached.path:mesh.count?'CPU':'Path')
   if(!keepCamera||!old.points.length)return fit()
   const [r,u]=axes(),delta=mesh.center.map((v,i)=>v-old.center[i])
   cx=(cx*old.size-dot(delta,r))/mesh.size
   cy=(cy*old.size-dot(delta,u))/mesh.size
   base*=mesh.size/old.size
   refresh()
  },
  axes,
  flash(range){
   clearTimeout(flashTimer)
   picked=range
   refresh()
   flashTimer=setTimeout(()=>{picked=null;refresh()},800)
  },
  isolate(range,refit){isolated=range;if(refit)fit();else refresh()},
  mode(name){style=Math.max(0,modes.indexOf(name));refresh()},
  project,unproject,capture,
  view(name){[angle,elev]=views[name]||views.Iso;fit()},
  wire(value){edges=!!value;refresh()},
  fit,resize,
  dispose(){
   clearTimeout(flashTimer)
   events.abort()
   observer.disconnect()
   cancelAnimationFrame(frame)
   canvas.style.touchAction=touch
   prepared.clear()
   gpu.dispose()
  }
 }
}
})();
