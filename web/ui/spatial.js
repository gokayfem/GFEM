;globalThis.spatial=function spatial(canvas,overlay){
 'use strict'
 const gl=canvas.getContext('webgl2',{antialias:true}),ctx=overlay.getContext('2d')
 if(!gl)throw Error('This viewport requires WebGL 2.')
 const palette=['#1748af','#0086eb','#00bfc6','#48cb83','#d6df44','#ffaf30','#e34420']
 const colors=[...palette,'#abc5d9','#334f69','#da491c','#bed2df','#547792']
 let program,buffers,flat=0
 const uniforms=new Map()
 function init(){
 program=gl.createProgram()
 function shader(type,source){
  const s=gl.createShader(type)
  gl.shaderSource(s,'#version 300 es\n'+source)
  gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
  gl.deleteShader(s)
 }
 // A particle uses one instanced quad. Reconstruct its visible hemisphere in
 // the fragment shader so intersecting particles and tank edges sort by depth.
 shader(gl.VERTEX_SHADER,`
  layout(location=0) in vec4 vertex;
  layout(location=1) in vec3 smoothNormal;
  out vec3 shading;
  uniform vec3 right,up,eye,scale;
  uniform vec2 pan;
  uniform float radius,bias;
  out vec2 uv;
  out vec3 position;
  uniform vec3 colors[12];
  flat out vec3 albedo;
  flat out float value;
  void main(){
   vec3 p=vertex.xyz;
   shading=vec3(dot(right,smoothNormal),dot(up,smoothNormal),dot(eye,smoothNormal));
   position=vec3(dot(right,p),dot(up,p),dot(eye,p));
   uv=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;
   gl_Position=vec4((position+vec3(uv*radius,0.))*scale+vec3(pan,-bias),1.);
   value=vertex.w;
   // All vertices of each primitive have the same field value.
   int i=int(value);
   albedo=colors[i];
   if(i<6)albedo=mix(albedo,colors[i+1],fract(value));
  }`)
 shader(gl.FRAGMENT_SHADER,`
  precision highp float;
  in vec2 uv;
  in vec3 position;
  in vec3 shading;
  flat in float value;
  flat in vec3 albedo;
  uniform vec3 scale;
  uniform float radius;
  uniform bool unlit,fringe;
  out vec4 pixel;
  void main(){
   vec3 color=albedo;
   float coverage=1.;
   vec3 light=normalize(vec3(-.45,.68,.85));
   gl_FragDepth=gl_FragCoord.z;
   if(radius>0.){
    // Width of one framebuffer pixel in squared-radius units.
    float r2=dot(uv,uv);
    float aa=max(.00001,.5*fwidth(r2));
    coverage=1.-smoothstep(1.-aa,1.+aa,r2);
    if(fringe ? coverage<=0.||coverage>=1. : coverage<1.)discard;
    vec3 n=vec3(uv,sqrt(max(0.,1.-r2)));
    gl_FragDepth+=.5*scale.z*radius*n.z;
    if(!unlit){
     // Broad upper-left key, sky fill and a soft glancing reflection.
     float diffuse=max(0.,dot(n,light));
     float rim=1.-n.z;
     float glint=max(0.,dot(n,normalize(light+vec3(0.,0.,1.))));
     color*=.54+.44*diffuse+.10*n.y;
     color+=vec3(.10,.17,.22)*rim*rim;
     color+=.31*pow(glint,40.)+.09*pow(glint,8.);
    }
   }else if(value<=7.){
    vec3 n=normalize(cross(dFdx(position),dFdy(position)));
    if(dot(shading,shading)>.001){
     n=normalize(shading);
     float shine=pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),26.);
     color*=.64+.45*max(0.,dot(n,light))+.12*n.y;
     color+=vec3(.25,.26,.28)*shine;
    }else color*=.69+.4*abs(dot(n,light));
   }
   pixel=vec4(color,1.)*coverage;
  }`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 uniforms.clear()
 gl.useProgram(program)
 gl.uniform3fv(loc('colors[0]'),colors.flatMap(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255)))
 gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
 gl.enable(gl.DEPTH_TEST)
 gl.depthFunc(gl.LEQUAL)
 gl.enableVertexAttribArray(0)
 buffers=[gl.createBuffer(),gl.createBuffer(),gl.createBuffer()]
 }
 function loc(name){
  if(!uniforms.has(name))uniforms.set(name,gl.getUniformLocation(program,name))
  return uniforms.get(name)
 }
 init()
 const frame=orthoFit()
 let batches=[],center,extent,depthSpan,legend,yaw=.52,pitch=.49,zoom=1,pan=[0,0]
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
 let tank,particles=new Float32Array(0),values=new Float64Array(0)
 function begin(lo,hi){
  tank=null
  batches=[]
  center=lo.map((v,k)=>(v+hi[k])/2)
  extent=hi.map((v,k)=>v-lo[k])
  depthSpan=Math.hypot(...extent)||1
 }
 function batch(data,mode,bias=0,radius=0,stride=4){
  if(!data.length)return
  if(batches.length===buffers.length)buffers.push(gl.createBuffer())
  const buffer=buffers[batches.length]
  const array=data instanceof Float32Array?data:new Float32Array(data)
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,array,gl.DYNAMIC_DRAW)
  batches.push({buffer,data:array,count:data.length/stride,mode,bias,radius,stride})
 }
 function put(data,p,value){
  data.push(p[0]-center[0],p[1]-center[1],p[2]-center[2],value)
 }
 function grid(scene){
  const [lo,hi]=scene.box
  begin(lo,hi)
  batch(boxLines(lo,hi,extent),gl.LINES)
  tank=scene.box
 }
 function boxLines(lo,hi,size){
  const lines=[]
  for(let k=0;k<3;k++){
   for(let j=0;j<4;j++){
    const p=lo.slice(),a=(k+1)%3,b=(k+2)%3
    if(j&1)p[a]=hi[a]
    if(j&2)p[b]=hi[b]
    put(lines,p,11);p[k]=hi[k];put(lines,p,11)
   }
  }
  for(let k=0;k<2;k++){
   const divisions=Math.max(2,Math.round(12*size[k]/Math.max(...size)))
   for(let i=1;i<divisions;i++){
    const p=lo.slice()
    p[k]+=size[k]*i/divisions
    put(lines,p,10);p[1-k]=hi[1-k];put(lines,p,10)
   }
  }
  return lines
 }
 function fluid({x,v,rho,pressure,fluid:n},scene,quantity='speed'){
  // Cases are immutable during a run. Keep the grid in the first batch.
  if(scene.box!==tank)grid(scene)
  if(quantity==='pressure'&&!pressure)quantity='speed'
  const buffer=buffers[1]
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  if(n>values.length){
   values=new Float64Array(n)
   particles=new Float32Array(4*n)
   gl.bufferData(gl.ARRAY_BUFFER,particles.byteLength,gl.DYNAMIC_DRAW)
  }
  let min=quantity==='density'?Infinity:0,max=-Infinity
  for(let i=0;i<n;i++){
   const j=i*3
   const q=quantity==='pressure'?pressure[i]:quantity==='density'?rho[i]:Math.hypot(v[j],v[j+1],v[j+2])
   values[i]=q;min=Math.min(min,q);max=Math.max(max,q)
   for(let k=0;k<3;k++)particles[4*i+k]=x[j+k]-center[k]
  }
  for(let i=0;i<n;i++)particles[4*i+3]=6*(values[i]-min)/(max-min||1)
  gl.bufferSubData(gl.ARRAY_BUFFER,0,particles,0,4*n)
  batches[1]={buffer,data:particles,count:n,mode:gl.TRIANGLE_STRIP,bias:0,radius:scene.spacing*.5}
  legend=[{speed:'Speed (m/s)',pressure:'Pressure (Pa)',density:'Density (kg/m³)'}[quantity],min,max]
  draw()
 }
 function mesh({vertices,faces},{wire=true,field,normals,symmetry=4,length,quality,bed,faceValues,smooth=false}={}){
  if(values.length)values=new Float64Array(0)
  const lo=vertices[0].slice(),hi=lo.slice()
  for(const p of vertices)for(let k=0;k<3;k++){
   lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])
  }
  begin(lo,hi)
  const triangles=[],edges=[],strokes=[]
  const deriveNormals=field&&!normals
  if(deriveNormals)normals=new Float64Array(3*vertices.length)
  faces.forEach((f,i)=>{
   const value=faceValues?faceValues[i]:quality?6*Math.max(0,Math.min(1,quality[i])):7
   if(deriveNormals){
    const edge=id=>vertices[id].map((x,k)=>x-vertices[f[0]][k])
    const normal=cross(edge(f[1]),edge(f[f.length-1]))
    for(const id of f)for(let k=0;k<3;k++)normals[3*id+k]+=normal[k]
   }
   for(let j=2;j<f.length;j++)for(const id of [f[0],f[j-1],f[j]])put(triangles,vertices[id],value)
   if(wire)f.forEach((id,j)=>{
    put(edges,vertices[id],8);put(edges,vertices[f[(j+1)%f.length]],8)
   })
  })
  if(smooth){
   // Only reconstructed density surfaces request smooth lighting. Face
   // diagnostics, wire views and all other workspaces keep flat shading.
   const sums=new Float64Array(3*vertices.length)
   for(const [a,b,c] of faces){
    const e=id=>vertices[id].map((v,k)=>v-vertices[a][k])
    const n=cross(e(b),e(c))
    for(const id of [a,b,c])for(let k=0;k<3;k++)sums[3*id+k]+=n[k]
   }
   const packed=new Float32Array(7*faces.length*3)
   let corner=0
   for(const face of faces)for(const id of face){
    for(let k=0;k<4;k++)packed[7*corner+k]=triangles[4*corner+k]
    const n=sums.subarray(3*id,3*id+3),len=Math.hypot(...n)||1
    for(let k=0;k<3;k++)packed[7*corner+4+k]=n[k]/len
    corner++
   }
   batch(packed,gl.TRIANGLES,0,0,7)
  }else batch(triangles,gl.TRIANGLES)
  batch(edges,gl.LINES,.0001)
  if(bed){
   // Fit and orbit the part even when the printer is much larger.
   const base=[center[0]-bed[0]/2,center[1]-bed[1]/2,lo[2]]
   const top=base.map((v,k)=>v+bed[k])
   depthSpan=Math.max(depthSpan,Math.hypot(...bed))
   batch(boxLines(base,top,bed),gl.LINES,-.0001)
  }
  if(field){
   const size=.36*(length||Math.max(...extent)/Math.sqrt(vertices.length))
   vertices.forEach((p,i)=>{
    const a=field.subarray(3*i,3*i+3)
    const b=cross(normals.subarray(3*i,3*i+3),a)
    const magnitude=Math.hypot(...b)||1
    for(let k=0;k<3;k++)b[k]/=magnitude
    for(let j=0;j<symmetry/2;j++){
     const t=j*2*Math.PI/symmetry
     for(const s of [-size,size])put(strokes,p.map((v,k)=>v+s*(a[k]*Math.cos(t)+b[k]*Math.sin(t))),9)
    }
   })
   batch(strokes,gl.LINES,.001)
  }
  legend=quality?['Face quality',0,1]:null
  draw()
 }
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=devicePixelRatio||1
  if(!extent||!w||!h||!program||gl.isContextLost())return
  for(const c of [canvas,overlay]){
   if(c.width!==Math.round(w*d))c.width=Math.round(w*d)
   if(c.height!==Math.round(h*d))c.height=Math.round(h*d)
  }
  const ca=Math.cos(yaw),sa=Math.sin(yaw),ce=Math.cos(pitch),se=Math.sin(pitch)
  const right=[ca,sa,0],eye=[sa*ce,-ca*ce,se],up=cross(eye,right)
  const bounds=frame.box(extent,right,up)
  const scale=zoom*Math.min(.89*w/bounds.width,.8*h/bounds.height)
  gl.viewport(0,0,canvas.width,canvas.height)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  gl.uniform3fv(loc('right'),right);gl.uniform3fv(loc('eye'),eye);gl.uniform3fv(loc('up'),up)
  gl.uniform3f(loc('scale'),2*scale/w,2*scale/h,-1/depthSpan)
  gl.uniform2f(loc('pan'),2*pan[0]/w,-2*pan[1]/h)
  for(const {buffer,count,mode,bias,radius,stride=4} of batches){
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
   gl.vertexAttribPointer(0,4,gl.FLOAT,false,4*stride,0)
   if(stride===7){
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1,3,gl.FLOAT,false,28,16)
   }else gl.disableVertexAttribArray(1)
   gl.vertexAttribDivisor(0,radius?1:0)
   gl.uniform1f(loc('radius'),radius)
   gl.uniform1f(loc('bias'),bias)
   if(radius){
    // Resolve opaque interiors first so a partial edge never hides a
    // particle behind it. The second pass shades only the narrow fringe.
    gl.uniform1i(loc('fringe'),0)
    gl.drawArraysInstanced(mode,0,4,count)
    gl.uniform1i(loc('fringe'),1)
    gl.depthMask(false)
    gl.enable(gl.BLEND)
    gl.drawArraysInstanced(mode,0,4,count)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
   }
   else gl.drawArrays(mode,0,count)
  }
  ctx.setTransform(d,0,0,d,0,0)
  ctx.clearRect(0,0,w,h)
  if(legend){
   const [title,min,max]=legend,fmt=v=>String(+v.toPrecision(4))
   ctx.fillStyle='rgba(255,255,255,.88)';ctx.fillRect(9,9,164,55)
   ctx.fillStyle='#20364d';ctx.font='600 12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif';ctx.textAlign='left'
   ctx.fillText(title,16,24)
   const ramp=ctx.createLinearGradient(16,0,166,0)
   palette.forEach((c,i)=>ramp.addColorStop(i/6,c))
   ctx.fillStyle=min===max?palette[0]:ramp;ctx.fillRect(16,31,150,8)
   ctx.fillStyle='#20364d';ctx.font='12px Consolas';ctx.fillText(fmt(min),16,55)
   if(max!==min){ctx.textAlign='right';ctx.fillText(fmt(max),166,55)}
  }
  ctx.textAlign='center';ctx.font='bold 12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif'
  for(let j=0;j<3;j++){
   const x=w-55,y=h-52
   ctx.strokeStyle=ctx.fillStyle=['#b93830','#178045','#1857bc'][j]
   ctx.lineWidth=2
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+32*right[j],y-32*up[j]);ctx.stroke()
   ctx.fillText('XYZ'[j],x+42*right[j],y-42*up[j]+4)
  }
 }
 function fit(){frame.reset();zoom=1;pan=[0,0];draw()}
 function reset(){yaw=.52;pitch=.49;fit()}
 let drag
 overlay.style.touchAction='none'
 overlay.oncontextmenu=e=>e.preventDefault()
 overlay.onpointerdown=e=>{
  overlay.setPointerCapture(e.pointerId)
  drag={yaw,pitch,pan,x:e.clientX,y:e.clientY,shift:e.shiftKey||e.button!==0}
 }
 overlay.onpointermove=e=>{
  if(!drag||!overlay.hasPointerCapture(e.pointerId))return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(drag.shift)pan=[drag.pan[0]+dx,drag.pan[1]+dy]
  else{yaw=drag.yaw+dx*.008;pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,drag.pitch+dy*.008))}
  draw()
 }
 function zoomBy(factor,x,y){
  const next=Math.max(.1,Math.min(50,zoom*factor))
  pan=orthoZoomPan(pan,next/zoom,x-overlay.clientWidth/2,y-overlay.clientHeight/2)
  zoom=next;draw()
 }
 overlay.onwheel=e=>{
  e.preventDefault()
  zoomBy(orthoWheel(e),e.offsetX,e.offsetY)
 }
 viewInput(overlay,{
  label:canvas.getAttribute('aria-label'),
  orbit(dx,dy){yaw+=dx*.008;pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,pitch+dy*.008));draw()},
  pan(dx,dy){pan=[pan[0]+dx,pan[1]+dy];draw()},
  zoom:zoomBy,
  begin(){drag=null}
 })
 new ResizeObserver(draw).observe(canvas)
 // Keep the uploaded arrays so a restored context shows the same scene.
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();program=null})
 canvas.addEventListener('webglcontextrestored',()=>{
  init()
  gl.uniform1i(loc('unlit'),flat)
  batches.forEach((b,i)=>{
   b.buffer=buffers[i]??=gl.createBuffer()
   gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer)
   gl.bufferData(gl.ARRAY_BUFFER,b.data,gl.DYNAMIC_DRAW)
  })
  if(values.length&&!batches[1]){
   gl.bindBuffer(gl.ARRAY_BUFFER,buffers[1])
   gl.bufferData(gl.ARRAY_BUFFER,particles.byteLength,gl.DYNAMIC_DRAW)
  }
  draw()
 })
 function unlit(enabled){
  flat=enabled?1:0
  if(program)gl.uniform1i(loc('unlit'),flat)
  draw()
 }
 return {fluid,mesh,fit,reset,unlit}
}
