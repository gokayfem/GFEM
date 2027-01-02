;(()=>{
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const d=Math.hypot(...a)||1;return a.map(x=>x/d)}
const rad=d=>d*Math.PI/180
const polar=(az,el)=>[Math.cos(rad(az))*Math.cos(rad(el)),Math.sin(rad(az))*Math.cos(rad(el)),Math.sin(rad(el))]
const parts=['triangles','lines','points']
function view(p){
 const z=polar(p.yaw,p.pitch),a=polar(p.yaw+90,0),b=cross(z,a),r=rad(p.roll)
 const x=a.map((n,i)=>Math.cos(r)*n+Math.sin(r)*b[i])
 return [x,cross(z,x),z]
}
function box(data,bounds){
 const min=bounds?bounds[0].slice():[Infinity,Infinity,Infinity]
 const max=bounds?bounds[1].slice():[-Infinity,-Infinity,-Infinity]
 for(const key of parts){
  const stream=key==='triangles'&&(data.motionSkin||data.scalarSkin)
  const a=stream?stream.geometry:data[key];if(!a)continue
  for(let i=0;i<a.length;i+=8)for(let j=0;j<3;j++){
   const x=a[i+j],y=x+(stream?.motion?stream.motion[i/2+j]:a[i+j+3]),r=a[i+7]
   min[j]=Math.min(min[j],x-r,y-r);max[j]=Math.max(max[j],x+r,y+r)
  }
 }
 const size=min.map((x,i)=>(max[i]-x)*.5),longest=Math.max(...size)
 if(!Number.isFinite(longest)||longest<=0)throw Error('No visible geometry. Restore hidden cells or choose another result.')
 return {center:min.map((x,i)=>x+size[i]),norm:1/longest,extent:size.map(x=>x/longest)}
}
// Share corner normals in a typed open-addressed table. Weight by
// corner angle to avoid diagonal bias in two-triangle quad patches.
// Matching is exact in reference space. Creases beyond 36 degrees
// stay separate, and flipped facet windings share oriented gradients.
function normalPlan(a){
 const len=a.length/8,size=2**Math.ceil(Math.log2(len*1.6)),mask=size-1
 const next=new Uint32Array(len),heads=new Uint32Array(size)
 const bits=new Uint32Array(a.buffer,a.byteOffset,a.length)
 for(let i=0;i<len;i++){
  const j=i*8
  let key=Math.imul(bits[j]&0x7fffffff,1597334677)^Math.imul(bits[j+1]&0x7fffffff,3812015801)^Math.imul(bits[j+2]&0x7fffffff,2798796415)
  key=(key^(key>>>16))&mask
  while(heads[key]){
   const k=(heads[key]-1)*8
   if(a[j]===a[k]&&a[j+1]===a[k+1]&&a[j+2]===a[k+2])break
   key=(key+1)&mask
  }
  next[i]=heads[key];heads[key]=i+1
 }
 const face=new Float32Array(len),weight=new Float32Array(len)
 facetNormals(a,face,weight)
 return {next,heads,face,weight}
}
function facetNormals(a,out,weight,motion,stride=4,start=0){
 for(let i=0;i<out.length;i+=3){
  const j=8*i,t=i*stride+start
  let ax=a[j+8]-a[j],bx=a[j+16]-a[j]
  let ay=a[j+9]-a[j+1],by=a[j+17]-a[j+1]
  let az=a[j+10]-a[j+2],bz=a[j+18]-a[j+2]
  if(motion){
   ax+=motion[t+stride]-motion[t];bx+=motion[t+2*stride]-motion[t]
   ay+=motion[t+stride+1]-motion[t+1];by+=motion[t+2*stride+1]-motion[t+1]
   az+=motion[t+stride+2]-motion[t+2];bz+=motion[t+2*stride+2]-motion[t+2]
  }
  const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,l=Math.sqrt(x*x+y*y+z*z)||1
  out[i]=x/l;out[i+1]=y/l;out[i+2]=z/l
  if(weight){
   const prod=ax*bx+ay*by+az*bz
   weight[i]=Math.atan2(l,prod)
   weight[i+1]=Math.atan2(l,ax*ax+ay*ay+az*az-prod)
   weight[i+2]=Math.max(0,Math.PI-weight[i]-weight[i+1])
  }
 }
}
function smoothNormals({heads,next,face,weight},out,reference,displaced){
 const size=heads.length,stride=reference&&displaced?6:3
 for(let slot=0;slot<size;slot++){
  const list=heads[slot]-1
  for(let j=list,rank=0;j>=0;j=next[j]-1,rank++){
   const base=j-j%3,q=j*stride
   let remaining=64
   // Reserve one sample for this corner when the scan won't reach it.
   if(rank>=remaining){
    remaining--
    if(reference)for(let k=0;k<3;k++)out[q+k]=weight[j]*face[base+k]
    if(displaced)for(let k=0;k<3;k++)out[q+stride-3+k]=weight[j]*displaced[base+k]
   }
   for(let r=list;r>=0&&remaining--;r=next[r]-1){
    const i=r-r%3
    const c=face[i]*face[base]+face[i+1]*face[base+1]+face[i+2]*face[base+2]
    if(Math.abs(c)<.805)continue
    const f=c<0?-weight[r]:weight[r]
    if(reference)for(let k=0;k<3;k++)out[q+k]+=f*face[i+k]
    if(displaced)for(let k=0;k<3;k++)out[q+stride-3+k]+=f*displaced[i+k]
   }
   for(let i=q;i<q+stride;i+=3){
    const d=Math.sqrt(out[i]**2+out[i+1]**2+out[i+2]**2)||1
    out[i]/=d;out[i+1]/=d;out[i+2]/=d
   }
  }
 }
 return out
}
function normals(a,animated,given){
 const plan=normalPlan(a),len=plan.face.length
 const displaced=animated?new Float32Array(len):plan.face
 if(animated)facetNormals(a,displaced,null,a,8,3)
 const out=smoothNormals(plan,new Float32Array(len*6),true,displaced)
 // Exact normals from the source replace the estimate. Zeros keep it.
 if(given?.length===len*3&&!animated)for(let i=0;i<len;i++){
  const x=given[3*i],y=given[3*i+1],z=given[3*i+2]
  if(x||y||z)out.set([x,y,z,x,y,z],6*i)
 }
 return out
}
// Pack per-vertex and per-corner normals of an indexed triangle mesh for normals().
function givenNormals(mesh){
 const {vertices,triangles,gradients=[],cornerNormals=[]}=mesh
 // Static Geometry snapshots use the same fans as the editor and GLB.
 // Simulation skins still compute their own normals as the load changes.
 if(globalThis.prepareGeometryView){
  const {data,count}=globalThis.prepareGeometryView(mesh)
  const packed=new Float32Array(count*3)
  for(let i=0;i<count;i++){
   packed[3*i]=data[11*i+3];packed[3*i+1]=data[11*i+4];packed[3*i+2]=data[11*i+5]
  }
  return packed
 }
 if(!gradients.length)return undefined
 const out=new Float32Array(triangles.length*9)
 triangles.forEach((t,f)=>{
  const [a,b,c]=t.map(i=>vertices[i])
  const face=unit(cross(b.map((v,k)=>v-a[k]),c.map((v,k)=>v-a[k])))
  t.forEach((i,k)=>{
   const own=cornerNormals[f]?.[k],n=own||gradients[i]
   if(!n)return
   const u=unit(n)
   if(own||dot(u,face)>.707107)out.set(u,9*f+3*k)
  })
 })
 return out
}
function render(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,preserveDrawingBuffer:false})
 if(!gl)throw Error('Enable WebGL 2 to render geometry in Media.')
 function program(v,f){
  const program=gl.createProgram()
  for(const [kind,text] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
   const shader=gl.createShader(kind)
   gl.shaderSource(shader,text);gl.compileShader(shader)
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
    const message=gl.getShaderInfoLog(shader)
    gl.deleteShader(shader);gl.deleteProgram(program);throw Error(message)
   }
   gl.attachShader(program,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
   const message=gl.getProgramInfoLog(program)
   gl.deleteProgram(program);throw Error(message)
  }
  const loc=Object.create(null)
  // Absent uniforms (e.g. optimized out of custom expressions) return null.
  const use=name=>name? (name in loc?loc[name]:loc[name]=gl.getUniformLocation(program,name)):gl.useProgram(program)
  use.remove=()=>gl.deleteProgram(program);return use
 }
 const [v,f,post,edges]=gfemMediaShaders
 const screen='#version 300 es\nvoid main(){gl_Position=vec4(float((gl_VertexID<<1)&2)*2.-1.,float(gl_VertexID&2)*2.-1.,0.,1.);}'
 const pass=program(screen,post)
 const resolve=program(screen,edges)
 const temporal=gfemMediaShaders[4]&&globalThis.GFEMTemporal?.(gl,program,screen,edges,gfemMediaShaders[4],bind)
 const aaTarget=gl.createFramebuffer(),scene=gl.createTexture()
 let aaWidth=0,aaHeight=0
 function prepareAA(w,h){
  gl.bindFramebuffer(gl.FRAMEBUFFER,aaTarget)
  if(aaWidth===w&&aaHeight===h)return
  bind(6,scene)
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE)
  for(const key of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,scene,0)
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
   throw Error('Antialiasing unavailable at this size. Reduce resolution or switch off smoothing.')
  aaWidth=w;aaHeight=h
 }
 let expression,draw
 function compile(code){
  if(expression===code)return
  const next=program(v,f.replace('/* expression */base','('+GFEMEffects.validate(code)+')'))
  draw?.remove();draw=next;expression=code
 }
 const target=gl.createFramebuffer(),color=gl.createTexture(),depth=gl.createTexture()
 const maxPoint=gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1],limit=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE))
 const buffer=parts.map(()=>({vao:gl.createVertexArray(),v:gl.createBuffer(),n:gl.createBuffer()}))
 function bind(i,t){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t)}
 function resize(w,h){
  canvas.width=w;canvas.height=h
  if(gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)throw Error('GPU size limit. Reduce output size.')
  gl.bindFramebuffer(gl.FRAMEBUFFER,target)
  for(const [i,t,attach,format,chan,type] of [[0,color,gl.COLOR_ATTACHMENT0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE],[1,depth,gl.DEPTH_STENCIL_ATTACHMENT,gl.DEPTH24_STENCIL8,gl.DEPTH_STENCIL,gl.UNSIGNED_INT_24_8]]){
   bind(i,t)
   for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
   for(const axis of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,axis,gl.NEAREST)
   gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,chan,type,null)
   gl.framebufferTexture2D(gl.FRAMEBUFFER,attach,gl.TEXTURE_2D,t,0)
  }
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer unavailable. Try a smaller size.')
  gl.viewport(0,0,w,h)
 }
 let old,smoothed,wasAnimated,previousOwner,ready=false
 function attrib(i,n,stride,start){
  gl.vertexAttribPointer(i,n,gl.FLOAT,false,4*stride,4*start);gl.enableVertexAttribArray(i)
 }
 function upload(data,smooth,animated,fixedSkin){
  const sameSource=previousOwner===fixedSkin&&wasAnimated===animated
  if(old===data&&smoothed===smooth&&sameSource)return
  for(let m=0;m<3;m++){
   const stream=m===0&&(animated?data.motionSkin:fixedSkin&&data.scalarSkin)
   const b=buffer[m],a=stream?stream.geometry:data[parts[m]]
   if(!b.count&&!a?.length&&!b.geometry)continue
   gl.bindVertexArray(b.vao)
   const same=stream&&b.geometry===a&&sameSource
   const fixedNormals=fixedSkin&&sameSource&&smooth===smoothed&&!animated&&
    b.count===a?.length/8&&(!stream&&!b.geometry||same)
   // Both split layouts omit fieldRadius.y (zero). In a moving skin
   // displacement and field share a single dynamic four-float buffer.
   if(stream){
    const values=animated?stream.motion:stream.field
    b.values??=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,b.values)
    if(same)gl.bufferSubData(gl.ARRAY_BUFFER,0,values)
    else{
     gl.bufferData(gl.ARRAY_BUFFER,values,gl.DYNAMIC_DRAW)
     if(animated)attrib(1,3,4,0)
     attrib(2,1,animated?4:1,animated?3:0)
    }
   }else if(b.geometry){
    gl.bindBuffer(gl.ARRAY_BUFFER,b.values)
    gl.bufferData(gl.ARRAY_BUFFER,0,gl.DYNAMIC_DRAW)
   }
   if(!same){
    gl.bindBuffer(gl.ARRAY_BUFFER,b.v)
    gl.bufferData(gl.ARRAY_BUFFER,a||0,stream?gl.STATIC_DRAW:gl.DYNAMIC_DRAW)
    if(!b.configured||b.geometry||stream){
     attrib(0,3,8,0)
     if(!stream||!animated)attrib(1,3,8,3)
     if(!stream)attrib(2,2,8,6)
     b.configured=true
    }
    b.geometry=stream?a:null
    b.count=a?a.length/8:0
   }
   if(m===0){
    if(fixedNormals)continue
    const lit=b.count&&b.count<=1500000&&smooth
    if(lit&&stream&&animated){
     // Keep reference normals on the GPU. Reuse the reference-space
     // corner lists, angles and both work arrays across saved frames.
     const reuse=same&&b.plan
     if(!reuse){
      b.plan=normalPlan(a)
      b.plan.facets=new Float32Array(b.count)
      b.plan.out=new Float32Array(b.count*3)
      gl.bindBuffer(gl.ARRAY_BUFFER,b.n)
      gl.bufferData(gl.ARRAY_BUFFER,smoothNormals(b.plan,b.plan.out,true),gl.STATIC_DRAW)
      attrib(3,3,3,0)
     }
     const {facets,out}=b.plan
     facetNormals(a,facets,null,stream.motion)
     out.fill(0)
     smoothNormals(b.plan,out,false,facets)
     b.displaced??=gl.createBuffer()
     gl.bindBuffer(gl.ARRAY_BUFFER,b.displaced)
     if(reuse)gl.bufferSubData(gl.ARRAY_BUFFER,0,out)
     else{
      gl.bufferData(gl.ARRAY_BUFFER,out,gl.DYNAMIC_DRAW)
      attrib(4,3,3,0)
     }
     continue
    }
    if(b.plan){
     b.plan=null
     gl.bindBuffer(gl.ARRAY_BUFFER,b.displaced)
     gl.bufferData(gl.ARRAY_BUFFER,0,gl.DYNAMIC_DRAW)
    }
    if(same&&!smooth&&!smoothed)continue
    gl.bindBuffer(gl.ARRAY_BUFFER,b.n)
    if(lit){
     gl.bufferData(gl.ARRAY_BUFFER,normals(a,animated,data.normals),gl.DYNAMIC_DRAW)
     attrib(3,3,6,0);attrib(4,3,6,3)
    }else{
     gl.bufferData(gl.ARRAY_BUFFER,0,gl.STATIC_DRAW)
     gl.disableVertexAttribArray(3);gl.disableVertexAttribArray(4)
    }
   }
  }
  gl.bindVertexArray(null)
  old=data;smoothed=smooth;wasAnimated=animated;previousOwner=fixedSkin
 }
 function branch(m,ranges){
  gl.uniform1i(draw('mode'),m)
  gl.bindVertexArray(m<3?buffer[m].vao:null)
  if(ranges){
   for(const [first,count] of ranges)gl.drawArrays(gl.TRIANGLES,first,count)
   return
  }
  gl.drawArrays([gl.TRIANGLES,gl.LINES,gl.POINTS,gl.TRIANGLES][m],0,m<3?buffer[m].count:3)
 }
 const photo=[gl.createTexture(),gl.createTexture()]
 const shadow=gl.createTexture(),shadowBuffer=gl.createFramebuffer(),bakeBuffer=gl.createBuffer()
 let previousBake,shadowSize=0,hall,shadowState
 function bake(a){
  if(previousBake===a)return
  gl.bindVertexArray(buffer[0].vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,bakeBuffer)
  gl.bufferData(gl.ARRAY_BUFFER,a||0,gl.STATIC_DRAW)
  if(a)attrib(5,4,4,0)
  else gl.disableVertexAttribArray(5)
  gl.bindVertexArray(null)
  previousBake=a
 }
 const maps=[null,null]
 function texture(i,image){
  temporal?.reset()
  bind(i+3,photo[i])
  if(image){
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
  }else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  maps[i]=image
 }
 texture(0,null);texture(1,null)
 const matrix=(name,m)=>gl.uniformMatrix3fv(draw(name),false,[0,1,2].flatMap(j=>m.map(r=>r[j])))
 function cast(cam,sun,N){
  const z=[0,1,2].map(i=>dot(sun,cam.map(row=>row[i])))
  const x=unit(cross(Math.abs(z[2])>.98?[1,0,0]:[0,0,1],z))
  const light=[x,cross(z,x),z]
  gl.bindFramebuffer(gl.FRAMEBUFFER,shadowBuffer)
  if(!shadowSize){
   bind(2,shadow)
   for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
   for(const type of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,type,gl.NEAREST)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,N,N,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0)
   gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow target unavailable. Turn off soft shadows.')
   shadowSize=N
  }
  bind(2,photo[0])
  matrix('camera',light);matrix('lightView',light)
  gl.uniform4f(draw('frame'),.5,.5,0,0)
  gl.uniform1i(draw('stencil'),1)
  gl.viewport(0,0,N,N)
  gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST)
  branch(0)
  gl.uniform1i(draw('stencil'),0)
  bind(2,shadow)
  return light
 }
 // The light follows the camera rotation, but translation, zoom and
 // color grading have no effect on the triangle shadow pass. Media
 // samples are immutable. A fixed skin also certifies identical X, D
 // and triangle incidence for subsequent scalar-only samples.
 function shadowsFor(data,source,cam,sun,center,norm,normal,offset,p){
  const owner=source.fixedSkin&&!source.factor?source:data
  const inputs=[draw,...center,norm,p.shape,p.load,p.yaw,p.pitch,p.roll,...sun,p.cutting]
  if(p.cutting)inputs.push(...normal,offset)
  const last=shadowState
  if(last?.owner===owner&&inputs.every((x,i)=>x===last.inputs[i])){
   // Other passes may have bound a different texture to this unit.
   bind(2,shadow)
   return last.light
  }
  const light=cast(cam,sun,1536)
  shadowState={owner,inputs,light}
  return light
 }
 function frame(w,h,data,source,bounds,p,s,palette,quality,ambient,inMotion=false){
  if(gl.isContextLost())throw Error('GPU connection lost. Reopen Media after recovery.')
  const aa=s.aa!==false&&(s.debug===0||s.debug===1)
  // Keep movie and export resolution. Avoid shading 2.7x the visible
  // preview area now that silhouettes have a dedicated reconstruction pass.
  const samples=aa&&quality===1.65?1.35:quality
  const ss=Math.min(samples,limit/Math.max(w,h),Math.sqrt(8300000/(w*h)))
  w=Math.round(w*ss);h=Math.round(h*ss)
  if(!ready||canvas.width!==w||canvas.height!==h){resize(w,h);ready=true}
  upload(data,s.smooth,Boolean(source.factor),source.fixedSkin?source:null)
  bake(ambient)
  const {center,norm,extent}=bounds
  const scale=p.zoom*Math.min(1,w/h)
  const cam=view(p),normal=polar(s.azimuth,s.tilt)
  const offset=p.cut*dot(normal.map(Math.abs),extent)
  compile(s.expression)
  draw()
  gl.uniform3fv(draw('center'),center)
  const outdoor=s.debug===0&&s.outdoor
  const elev=rad(s.sun),az=rad(s.light-60)
  const sun=[Math.cos(elev)*Math.sin(az),Math.sin(elev),Math.cos(elev)*Math.cos(az)]
  if(s.env&&!hall){gl.activeTexture(gl.TEXTURE5);hall=uploadGFEMEnv(gl)}
  bind(5,hall||photo[0])
  gl.uniform1i(draw('hall'),5);gl.uniform1i(draw('workshop'),+s.env)
  const shadows=outdoor&&s.shadows&&buffer[0].count>0
  gl.uniform3fv(draw('keyLight'),sun)
  const liquid=s.liquid&&!!data.points&&s.debug===0
  gl.uniform1f(draw('expand'),liquid?1.65:1)
  gl.uniform1f(draw('load'),p.load)
  gl.uniform1f(draw('low'),source.hi?source.lo/source.hi:0)
  gl.uniform1f(draw('roughness'),s.rough/100);gl.uniform1f(draw('tiling'),s.tile)
  gl.uniform1f(draw('haze'),s.haze/100)
  gl.uniform4f(draw('plane'),...normal,offset)
  gl.uniform2f(draw('size'),w,h)
  gl.uniform3fv(draw('colors'),palette.flatMap(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)))
  for(const [k,v] of Object.entries({norm,height:h,shape:p.shape,pointLimit:maxPoint,turn:rad(s.light),reveal:p.reveal,shotTime:p.t,fieldMix:s.blend/100}))
   gl.uniform1f(draw(k),v)
  for(const [k,v] of Object.entries({outdoor,shadows,sunMap:2,paintTex:3,bumpTex:4,hasPaint:!!maps[0],hasBump:!!maps[1],
   influence:s.influence,cutting:p.cutting,contours:s.contours,debug:s.debug,finish:s.finish,stencil:0}))
   gl.uniform1i(draw(k),Number(v))
  const lightView=shadows?shadowsFor(data,source,cam,sun,center,norm,normal,offset,p):null
  if(!shadows){shadowState=null;bind(2,photo[0])}
  matrix('camera',cam);gl.uniform4f(draw('frame'),scale*h/w,scale,p.x,p.y)
  gl.viewport(0,0,w,h)
  gl.bindFramebuffer(gl.FRAMEBUFFER,target)
  gl.clearColor(0,0,0,0)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT)
  gl.enable(gl.DEPTH_TEST)
  // Only the color pass uses camera visibility. Offscreen casters and
  // the entire stencil parity pass keep the original draw.
  if(buffer[0].count){
   const ranges=s.cull!==false&&!data.motionSkin&&globalThis.GFEMVisibility?.ranges(
    buffer[0].geometry||data.triangles,bounds,cam,[scale*h/w,scale,p.x,p.y],p,normal,offset)
   branch(0,ranges)
  }
  for(const m of [1,2])if(buffer[m].count)branch(m)
  if(p.cutting&&source.closed&&s.caps&&buffer[0].count){
   gl.enable(gl.STENCIL_TEST)
   gl.disable(gl.DEPTH_TEST)
   gl.stencilFunc(gl.ALWAYS,0,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.INVERT)
   gl.colorMask(false,false,false,false)
   gl.uniform1i(draw('stencil'),1);branch(0)
   gl.colorMask(true,true,true,true);gl.uniform1i(draw('stencil'),0)
   gl.enable(gl.DEPTH_TEST)
   gl.stencilFunc(gl.NOTEQUAL,0,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP)
   branch(3)
   gl.disable(gl.STENCIL_TEST)
  }
  gl.disable(gl.DEPTH_TEST)
  gl.bindVertexArray(null)
  if(aa)prepareAA(w,h)
  else gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  pass();bind(1,depth);bind(0,color)
  if(outdoor&&(s.bloom||s.meter)){
   gl.generateMipmap(gl.TEXTURE_2D)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  }else gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.uniform1i(pass('hall'),5);gl.uniform1i(pass('workshop'),+s.env)
  gl.uniform1i(pass('liquid'),+liquid)
  gl.uniform1f(pass('radius'),liquid?data.points[7]*norm*1.65:0)
  gl.uniform1i(pass('outdoor'),+outdoor)
  gl.uniform1i(pass('matte'),+(s.finish===5&&!outdoor))
  const floor=!!(s.floor&&outdoor&&cam[2][2]>.01&&[0,1,4].includes(s.stage))
  gl.uniform1i(pass('showFloor'),+floor)
  if(floor){
   gl.uniform4f(pass('floorFrame'),scale*h/w,scale,p.x,p.y)
   gl.uniform3fv(pass('floorExtent'),extent)
   gl.uniformMatrix3fv(pass('floorCamera'),false,[0,1,2].flatMap(j=>cam.map(row=>row[j])))
   gl.uniform1i(pass('floorShadows'),+shadows)
   gl.uniform1i(pass('floorMap'),2)
   if(shadows)gl.uniformMatrix3fv(pass('floorLight'),false,[0,1,2].flatMap(j=>lightView.map(row=>row[j])))
  }
  gl.uniform1i(pass('meter'),+s.meter);gl.uniform1i(pass('bloom'),+s.bloom)
  gl.uniform3fv(pass('keyLight'),sun)
  gl.uniform1f(pass('exposure'),s.ev);gl.uniform1f(pass('haze'),s.haze/100)
  gl.uniform1i(pass('depth'),1);gl.uniform1i(pass('stage'),s.stage);gl.uniform1i(pass('debug'),s.debug)
  gl.uniform2f(pass('size'),w,h);gl.uniform1f(pass('scale'),scale)
  gl.drawArrays(gl.TRIANGLES,0,3)
  if(aa&&inMotion&&temporal?.paint(w,h,data,source,bounds,p,s,ambient,cam,scale,scene,depth,palette))return canvas
  temporal?.reset()
  if(aa){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null)
   resolve();bind(6,scene)
   gl.uniform1i(resolve('scene'),6)
   gl.uniform2f(resolve('stepUV'),1/w,1/h)
   gl.drawArrays(gl.TRIANGLES,0,3)
  }
  return canvas
 }
 return {frame,compile,texture,maps,history:temporal?.status,clear(){temporal?.clear();shadowState=null;if(!gl.isContextLost()){
  texture(0,null);texture(1,null);bake(null);upload({},false,false)
  if(aaWidth)prepareAA(1,1)
  resize(1,1);bind(0,color);gl.generateMipmap(gl.TEXTURE_2D)
 }}}
}
globalThis.GFEMStage={box,render,view,normals,givenNormals}
})()
