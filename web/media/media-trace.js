;(()=>{
 'use strict'
 const vertex=`#version 300 es
 void main(){
  gl_Position=vec4(float((gl_VertexID<<1)&2)*2.-1.,float(gl_VertexID&2)*2.-1.,0.,1.);
 }`
 const display=`#version 300 es
 precision highp float;
 uniform highp sampler2D average;
 uniform float exposure,smoothing;
 out vec4 pixel;
 // A small bilateral gather in compressed radiance space. Keep the center
 // alpha exactly, avoid crossing silhouettes, and weight chroma separately
 // so saturated field boundaries stay sharp even at equal luminance.
 vec3 filterLight(ivec2 xy,vec3 light,float alpha){
  ivec2 end=textureSize(average,0)-1;
  vec3 key=sqrt(light/(1.+light));
  vec3 axis=vec3(.25,.60,.15);
  float luma=dot(key,axis),peak=0.,support=0.;
  vec3 sum=key;
  float mass=1.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
   int r=x*x+y*y;
   if(r==0||r>5)continue;
   vec4 q=texelFetch(average,clamp(xy+ivec2(x,y),ivec2(0),end),0);
   if(q.a<.001||abs(q.a-alpha)>.09)continue;
   vec3 rgb=max(vec3(0),q.rgb/q.a*exposure);
   vec3 a=sqrt(rgb/(1.+rgb));
   float v=dot(a,axis);
   if(r<=2){support=max(support,min(peak,v));peak=max(peak,v);}
   float d=v-luma;
   vec3 chroma=(a-key)-d;
   float k=exp2(-.51*float(r)-d*d*38.-dot(chroma,chroma)*95.);
   sum+=a*k;
   mass+=k;
  }
  // Limit isolated bright samples without clipping continuous highlights.
  vec3 c=mix(key,sum/mass,smoothing);
  if(support>0.&&luma>support+.165)
   c*=mix(1.,(support+.035)/luma,min(1.,smoothing*1.18));
  c*=c;
  return c/max(vec3(.00001),1.-c);
 }
 void main(){
  vec4 sampleColor=texelFetch(average,ivec2(gl_FragCoord.xy),0);
  float alpha=clamp(sampleColor.a,0.,1.);
  if(alpha==0.){pixel=vec4(0);return;}
  // Undo coverage before applying the nonlinear ACES fitted curve.
  vec3 x=max(vec3(0),sampleColor.rgb/alpha*exposure);
  if(smoothing>0.)x=filterLight(ivec2(gl_FragCoord.xy),x,alpha);
  vec3 y=clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
  vec3 srgb=mix(12.92*y,1.055*pow(y,vec3(1./2.4))-.055,step(vec3(.0031308),y));
  pixel=vec4(srgb*alpha,alpha);
 }`
 function program(gl,fragment){
  const p=gl.createProgram()
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const shader=gl.createShader(type)
   gl.shaderSource(shader,src)
   gl.compileShader(shader)
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('Trace shader: '+gl.getShaderInfoLog(shader))
   gl.attachShader(p,shader)
   gl.deleteShader(shader)
  }
  gl.linkProgram(p)
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('Trace program: '+gl.getProgramInfoLog(p))
  return p
 }
 async function fence(gl,signal){
  const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(!sync)throw Error('Unable to monitor tracing progress.')
  gl.flush()
  try{
   for(;;){
    // Give the browser an opportunity to submit commands and process Cancel.
    await new Promise(resolve=>setTimeout(resolve,0))
    signal?.throwIfAborted()
    const status=gl.clientWaitSync(sync,0,0)
    if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)return
    if(status===gl.WAIT_FAILED||gl.isContextLost())throw Error('GPU lost during tracing. Reduce the image size.')
   }
  }finally{gl.deleteSync(sync)}
 }
 globalThis.gfemTraceFrame=async function({canvas,scene,pose,s,palette,samples,progress,signal}){
  signal?.throwIfAborted()
  const {width:w,height:h}=canvas
  if(!w||!h||w*h>8294400||Math.max(w,h)>4096)throw Error('Choose a trace resolution up to 4K.')
  if(!Number.isInteger(samples)||samples<1||samples>128)throw Error('Choose 1 to 128 trace samples.')
  const output=canvas.getContext('2d')
  if(!output)throw Error('A 2D destination is required for tracing.')
  const surface=document.createElement('canvas')
  surface.width=w;surface.height=h
  const gl=surface.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false})
  if(!gl)throw Error('Path tracing requires WebGL 2.')
  const release=gl.getExtension('WEBGL_lose_context')
  try{
   if(!gl.getExtension('EXT_color_buffer_float'))throw Error('Path tracing requires floating-point color buffers.')
   const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE)
   if(Math.max(w,h)>limit||gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)
    throw Error('Trace image exceeds GPU limits.')
   const trace=program(gl,gfemTraceGLSL),film=program(gl,display)
   const loc=name=>gl.getUniformLocation(trace,name)
   function bind(slot,texture){
    gl.activeTexture(gl.TEXTURE0+slot)
    gl.bindTexture(gl.TEXTURE_2D,texture)
   }
   function texture(slot){
    const t=gl.createTexture()
    bind(slot,t)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
    return t
   }
   function check(){
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)
     throw Error('GPU tracing failed. Try a smaller mesh or lower resolution.')
   }
   // Upload full rows directly. Only the final partial row needs CPU padding.
   function table(slot,values){
    const rows=Math.floor(values.length/4096),tail=values.length%4096
    const height=rows+Number(tail!==0)
    if(!(values instanceof Float32Array)||!height||height>limit)throw Error('Invalid or oversized tracing geometry.')
    texture(slot)
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,1024,height)
    if(rows)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,1024,rows,gl.RGBA,gl.FLOAT,values)
    if(tail){
     const row=new Float32Array(4096)
     row.set(values.subarray(rows*4096))
     gl.texSubImage2D(gl.TEXTURE_2D,0,0,rows,1024,1,gl.RGBA,gl.FLOAT,row)
    }
    check()
   }
   table(0,scene.tree);table(1,scene.mesh)
   const maps=scene.maps||[]
   for(let i=0;i<2;i++){
    texture(3+i)
    if(maps[i]){
     gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true)
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,maps[i])
     gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
     gl.generateMipmap(gl.TEXTURE_2D)
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    }else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    check()
   }
   if(s.env){
    gl.activeTexture(gl.TEXTURE5)
    const hall=await globalThis.uploadGFEMEnv(gl)
    signal?.throwIfAborted()
    bind(5,hall)
   }else{
    texture(5)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
   }
   check()
   const targets=[0,1].map(()=>{
    const image=texture(2),buffer=gl.createFramebuffer()
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,w,h)
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,image,0)
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Floating-point trace framebuffer unavailable.')
    gl.clear(gl.COLOR_BUFFER_BIT)
    return {image,buffer}
   })
   check()
   gl.viewport(0,0,w,h)
   gl.useProgram(film)
   gl.uniform1i(gl.getUniformLocation(film,'average'),2)
   gl.uniform1f(gl.getUniformLocation(film,'exposure'),2**(s.ev??0))
   gl.useProgram(trace)
   const camera=GFEMStage.view(pose),scale=pose.zoom*Math.min(1,w/h),rad=Math.PI/180
   gl.uniformMatrix3fv(loc('camera'),false,[0,1,2].flatMap(j=>camera.map(row=>row[j])))
   gl.uniform4f(loc('frame'),scale*h/w,scale,pose.x,pose.y)
   gl.uniform2f(loc('size'),w,h)
   gl.uniform3fv(loc('lo'),scene.lo);gl.uniform3fv(loc('hi'),scene.hi)
   gl.uniform3fv(loc('colors[0]'),palette.flatMap(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)))
   for(const [name,value] of Object.entries({tree:0,mesh:1,average:2,paintTex:3,bumpTex:4,hall:5,workshop:s.env,
    nodes:scene.count,creaseBase:6*(scene.mesh.length/28),finish:s.finish,stage:s.stage,hasPaint:!!maps[0],hasBump:!!maps[1],
    influence:s.influence,outdoor:s.outdoor,ground:s.ground,contours:s.contours}))
    gl.uniform1i(loc(name),Number(value??0))
   for(const [name,value] of Object.entries({turn:rad*(s.light??0),roughness:.01*(s.rough??31),
    fieldMix:.01*(s.blend??100),reveal:pose.reveal??1,load:pose.load??1,low:scene.low??0,
    floorZ:scene.lo[2]-.00015,focus:s.focus??0,aperture:s.aperture??0,tiling:s.tile??1,
    sunElev:rad*(s.sun??16),bevel:.001*(s.bevel??0),lens:.01*(s.lens??0),haze:.01*(s.haze??0)}))
    gl.uniform1f(loc(name),value)
   check()
   const tile=96,columns=Math.ceil(w/tile),tiles=columns*Math.ceil(h/tile)
   let batch=1
   const iteration=loc('iteration'),smoothing=gl.getUniformLocation(film,'smoothing')
   for(let i=0;i<samples;i++){
    signal?.throwIfAborted()
    const back=targets[i%2],next=targets[1-i%2]
    gl.useProgram(trace)
    gl.bindFramebuffer(gl.FRAMEBUFFER,next.buffer)
    bind(2,back.image)
    gl.uniform1i(iteration,i)
    gl.enable(gl.SCISSOR_TEST)
    for(let first=0;first<tiles;){
     const end=Math.min(tiles,first+batch),start=performance.now()
     for(let j=first;j<end;j++){
      const x=j%columns*tile,y=Math.floor(j/columns)*tile
      gl.scissor(x,y,Math.min(tile,w-x),Math.min(tile,h-y))
      gl.drawArrays(gl.TRIANGLES,0,3)
     }
     await fence(gl,signal)
     check()
     const elapsed=performance.now()-start
     // Bound the GPU queue on slow devices and reduce fence overhead on fast ones.
     if(elapsed>40)batch=Math.max(1,Math.floor(batch/2))
     else if(elapsed<14&&end-first===batch)batch=Math.min(32,2*batch)
     first=end
    }
    gl.disable(gl.SCISSOR_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.useProgram(film)
    bind(2,next.image)
    gl.uniform1f(smoothing,s.denoise?Math.max(.4,.88/Math.sqrt(1+i/32)):0)
    gl.drawArrays(gl.TRIANGLES,0,3)
    check()
    output.save()
    output.resetTransform()
    output.globalCompositeOperation='copy'
    output.globalAlpha=1
    output.drawImage(surface,0,0)
    output.restore()
    await progress?.(i+1,samples)
    signal?.throwIfAborted()
   }
   return canvas
  }finally{
   // The transient context owns the BVH textures and both HDR targets.
   release?.loseContext()
  }
 }
})()
