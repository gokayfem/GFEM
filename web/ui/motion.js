;(()=>{
'use strict'
const $=id=>document.getElementById('mot'+id), num=id=>Number($(id).value)
const text=(id,value)=>$(id).textContent=value
const c=$('Canvas'),gl=c.getContext('webgl2')
let data,faces,buf,p,hi,timer,yaw=.62,elev=.38
let centered,fitMag,radius,zoom=1,pan=[0,0]
function init(){
try {
 if(!gl)throw Error('WebGL2 is unavailable. The response plot remains available.')
 let v=`#version 300 es
 precision highp float;
 layout(location=0) in vec3 xyz;
 layout(location=1) in vec3 attrs;
 uniform vec3 eye;
 uniform vec3 scale;
 uniform vec2 pan;
 out vec3 x,uv;
 `+document.getElementById('cam').textContent.split('/// Focal')[0]+`
 void main(){
 x=vec3(xyz.x,xyz.z,-xyz.y)*cameraMatrix(eye,vec3(0.),0.);
 gl_Position=vec4(x*scale+vec3(pan,0.),1.);
 uv=attrs;
 }`
 let f=`#version 300 es
 precision highp float;
 uniform float edges;
 in vec3 x,uv;
 out vec4 pixel;
 void main(){
 vec3 n=normalize(cross(dFdx(x),dFdy(x)));
 float light=.71+.29*abs(dot(n,normalize(vec3(.41,.73,-.76))));
 const vec3 ramp[9]=vec3[9](vec3(0.098,0.1725,0.7529),vec3(0.0275,0.4157,1.0),vec3(0.0,0.7451,0.9608),vec3(0.0,0.8627,0.7922),vec3(0.2824,0.8275,0.2471),vec3(0.8039,0.898,0.1725),vec3(1.0,0.8353,0.1686),vec3(1.0,0.4627,0.1373),vec3(0.8667,0.1451,0.1098));
 float u=clamp(uv.z,0.,1.)*8.;
 int i=min(7,int(u));
 vec3 col=mix(ramp[i],ramp[i+1],u-float(i))*light;
 vec2 d=min(uv.xy,1.-uv.xy)/max(fwidth(uv.xy),vec2(.00001));
 pixel=vec4(col*mix(1.,.48+.52*smoothstep(.04,.88,min(d.x,d.y)),edges),1.);
 }`
 p=gl.createProgram()
 for(let [k,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
 let h=gl.createShader(k);gl.shaderSource(h,s);gl.compileShader(h)
 if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(h))
 gl.attachShader(p,h)}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
 gl.useProgram(p);gl.enable(gl.DEPTH_TEST)
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
 for(let i of [0,1]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,12*i)}
}catch(e){p=null;c.hidden=true;$('Fail').textContent=e.message}
}
init()
c.addEventListener('webglcontextlost',e=>{e.preventDefault();p=null})
c.addEventListener('webglcontextrestored',()=>{init();draw()})

function stop(){
 clearInterval(timer)
 timer=null
 text('Play','Play')
}
function solve(){
 stop()
 const enabled=$('Stop').checked
 const fields={Force:'force',Torque:'torque',E:'E'}
 if(enabled)Object.assign(fields,{Gap:'gap',Spring:'spring stiffness'})
 for(const id of Object.keys(fields)){
  const input=$(id)
  if(!Number.isFinite(input.valueAsNumber)||!input.checkValidity()){
   text('Status','Enter '+fields[id]+' between '+input.min+' and '+input.max+'.'+(data?' Showing the previous run.':''))
   input.focus()
   return
  }
 }
 const force=num('Force'),torque=num('Torque'),E=num('E')
 try{
  const params=enabled?{gap_m:num('Gap')*1e-6,stiffness_N_m:num('Spring')*1e6}:null
  const result=runTwist(getGFEM(),force,torque,E*1e9,params)
  const max=[0,0]
  for(const [u,s] of result.frames){
   for(let i=0;i<u.length;i+=3)max[0]=Math.max(max[0],Math.hypot(u[i],u[i+1],u[i+2]))
   max[1]=Math.max(max[1],...s)
  }
  if(![...max,...result.trace.flat(),result.log.energy_defect].every(Number.isFinite))throw Error('Nonfinite response')
  data=result
  centered=data.x.map(([x,y,z])=>[x-90,y-6,z])
  fitMag=null
  faces=data.faces
  hi=max
  buf=new Float32Array(faces.length*36)
  const log=data.log
  text('Status','Solved · '+force+' N / '+torque+' N·m / '+E+' GPa'+
   (enabled?' / stop '+num('Gap')+' µm at '+num('Spring')+' MN/m':''))
  $('PeakRow').hidden=$('FirstRow').hidden=$('ReactionField').disabled=!enabled
  if(enabled){
   text('Peak',log.peak_stop_reaction_N.toPrecision(4)+' N')
   text('First',log.first_active_step===null?'No contact':log.first_active_step+' · '+(log.first_active_step*.01).toFixed(2)+' ms')
  }else if(num('Field')===10)$('Field').value=3
  text('Z',log.peak_abs_tip_z_um.toPrecision(4)+' µm')
  text('Spin',log.peak_abs_spin_mrad.toPrecision(4)+' mrad')
  text('Defect',force||torque?log.energy_defect.toExponential(2):'— (zero load)')
  $('Play').disabled=false
  $('Zoom').value=hi[0]?Math.min(300,Math.max(1,Math.round(18000/hi[0]))):1
 }catch(err){
  text('Status','Solve failed. '+err.message+(data?' Showing the previous run.':''))
  return
 }
 draw()
}
// Enclose every frame at the requested deformation, independent of orbit and time.
function fit(mag){
 if(mag===fitMag)return
 let r2=0
 for(const [u] of data.frames)for(let i=0;i<centered.length;i++){
  const a=centered[i],k=3*i
  const x=a[0]+u[k]*mag*.001,y=a[1]+u[k+1]*mag*.001,z=a[2]+u[k+2]*mag*.001
  r2=Math.max(r2,x*x+y*y+z*z)
 }
 radius=Math.sqrt(r2)
 fitMag=mag
}
function draw(){
 if(!data||document.getElementById('motion').hidden)return
 const j=num('Time'),mode=num('Mode'),mag=num('Zoom'),[u,s]=data.frames[j],tr=data.trace[j]
 text('Where',(tr[0]*1e3).toFixed(2)+' ms')
 text('Loads',tr[5].toFixed(1)+' N / '+tr[6].toFixed(2)+' N·m')
 text('Hi',hi[mode].toPrecision(4)+(mode?' MPa':' µm'))
 text('Mag',mag+'×')
 const field=num('Field'),[factor,unit]=({3:[1e6,' µm'],4:[1e3,' mrad'],10:[1,' N']})[field]
 const track=data.trace.map(row=>row[field]*factor)
 const top=Math.max(...track.map(Math.abs))
 text('Now',track[j].toPrecision(4)+unit)
 text('Scale',top?'±'+top.toPrecision(3)+unit:'0'+unit)
 $('Path').setAttribute('d',track.map((v,i)=>(i?'L':'M')+i*6+' '+(50-46*v/(top||1))).join(' '))
 $('Marker').setAttribute('d','M'+j*6+' 0V100')
 if(!p||!c.clientWidth||!c.clientHeight)return
 let dpr=Math.min(devicePixelRatio,2),w=Math.round(c.clientWidth*dpr),h=Math.round(c.clientHeight*dpr)
 if(c.width!==w||c.height!==h){c.width=w;c.height=h}
 gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 let t=0
 for(let face of faces)for(let i of [0,1,2,2,3,0]){
 let n=face[i],k=n*3
 for(let m=0;m<3;m++)buf[t++]=centered[n][m]+u[k+m]*mag*.001
 buf[t++]=i===1||i===2;buf[t++]=i>1
 buf[t++]=(mode?s[face[4]]:Math.hypot(u[k],u[k+1],u[k+2]))/(hi[mode]||1)
 }
 gl.bufferData(gl.ARRAY_BUFFER,buf,gl.DYNAMIC_DRAW)
 const loc=k=>gl.getUniformLocation(p,k)
 gl.uniform1f(loc('edges'),+$('Wire').checked)
 gl.uniform3f(loc('eye'),Math.sin(yaw)*Math.cos(elev),Math.sin(elev),Math.cos(yaw)*Math.cos(elev))
 fit(mag)
 const scale=.94/radius,span=zoom*scale*Math.min(w,h)
 gl.uniform3f(loc('scale'),span/w,span/h,scale)
 gl.uniform2f(loc('pan'),2*pan[0]/c.clientWidth,-2*pan[1]/c.clientHeight)
 gl.drawArrays(gl.TRIANGLES,0,faces.length*6)
}

if(globalThis.GFEMSources)GFEMSources.motion=({noStream=false}={})=>{
 if(!data)return null
 const {x,frames,trace,faces}=data,mode=num('Mode'),factor=num('Zoom'),peak=hi[mode]
 const quads=faces.map(f=>f.slice(0,4))
 // Capture the exact triangle order once. Stress belongs to the owning
 // element, so coincident vertices can have different field values.
 const nodes=noStream?null:new Uint32Array(6*faces.length)
 let count=0
 const geometry=nodes&&GFEMSkin(x,quads,id=>{nodes[count++]=id;return 0})
 const scale=factor*.001
 const bounds=[[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]]
 // Positions are in mm, while the stored response is in micrometres.
 for(const [u] of frames)for(let i=0;i<x.length;i++)for(let k=0;k<3;k++){
  const a=x[i][k],b=a+u[3*i+k]*factor*.001
  bounds[0][k]=Math.min(bounds[0][k],a,b)
  bounds[1][k]=Math.max(bounds[1][k],a,b)
 }
 return {title:'Dynamics',field:mode?'Von Mises of mean stress':'Displacement magnitude',
  unit:mode?'MPa':'µm',lo:0,hi:peak,factor,frames:frames.length,frame:num('Time'),bounds,closed:true,
  note:$('Status').textContent.startsWith('Solved')?'Transient solution · fixed range across all frames':
   'Previous solved run · current inputs have not been applied',
  get(index){
   const [u,s]=frames[index],time=(trace[index][0]*1e3).toFixed(2)+' ms'
   if(geometry){
    const motion=new Float32Array(nodes.length*4)
    for(let i=0;i<nodes.length;i++){
     const k=nodes[i]*3,j=4*i
     motion[j]=u[k]*scale
     motion[j+1]=u[k+1]*scale
     motion[j+2]=u[k+2]*scale
     const v=mode?s[faces[Math.floor(i/6)][4]]:Math.hypot(u[k],u[k+1],u[k+2])
     motion[j+3]=v/(peak||1)
    }
    return gfemMotionSample({time},{geometry,motion})
   }
   const U=x.map((_,i)=>u.slice(3*i,3*i+3))
   const value=(id,i)=>(mode?s[faces[i][4]]:Math.hypot(...U[id]))/(peak||1)
   return {triangles:GFEMSkin(x,quads,value,U,scale),time}
  }}
}
function orbit(x,y){yaw+=x;elev=Math.max(-1.48,Math.min(1.48,elev+y));draw()}
let held=null
c.onpointerdown=e=>{held=e.pointerId;c.setPointerCapture(e.pointerId)}
c.onpointermove=e=>{if(held===e.pointerId&&c.hasPointerCapture(e.pointerId))orbit(-e.movementX*.01,e.movementY*.01)}
c.onkeydown=e=>{let d={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[e.key];if(d&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();orbit(...d)}}
viewInput(c,{
 pan(dx,dy){pan=[pan[0]+dx,pan[1]+dy];draw()},
 zoom(factor,x,y){
  const next=Math.max(.25,Math.min(15,zoom*factor))
  pan=orthoZoomPan(pan,next/zoom,x-c.clientWidth/2,y-c.clientHeight/2)
  zoom=next;draw()
 },
 begin(){held=null}
})
$('Reset').onclick=()=>{yaw=.62;elev=.38;zoom=1;pan=[0,0];draw()}

$('Play').onclick=()=>{
 if(timer)return stop()
 if(num('Time')===100)$('Time').value=0
 draw()
 text('Play','Pause')
 timer=setInterval(()=>{
  $('Time').value=num('Time')+1
  draw()
  if(num('Time')>=100)stop()
 },60)
}
$('Solve').onclick=solve
for(const id of ['Force','Torque','E','Stop','Gap','Spring'])$(id).oninput=()=>{
 stop()
 $('Params').hidden=!$('Stop').checked
 text('Status','Edits pending.'+(data?' Showing the previous run.':'')+' Run simulation to apply.')
}
for(const id of ['Wire','Mode','Zoom','Field'])$(id).oninput=draw
$('Time').oninput=()=>{stop();draw()}
for(const b of document.querySelectorAll('[data-page]'))b.addEventListener('click',()=>{
 stop()
 if(b.dataset.page==='motion')data?draw():solve()
})
new ResizeObserver(draw).observe(c)
})()

