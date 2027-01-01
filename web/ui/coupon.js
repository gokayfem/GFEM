;(()=>{
'use strict'
const $=id=>document.getElementById('cp'+id), num=id=>$(id).valueAsNumber
const text=(id,v)=>$(id).textContent=v
const F=Float64Array, load='#1265ad', unload='#ca5117'
let result,timer,replay

// Five axial stations. The two low bits of each node index select y and z.
const x=F.from({length:60},(_,i)=>{
 const n=Math.floor(i/3)
 return 10*[n>>2,n&1,(n>>1)&1][i%3]
})
const cells=Uint32Array.from({length:32},(_,i)=>4*(i>>3)+4*(i&1)+((i&7)>>1))
const fixed=Uint32Array.from(x,(v,i)=>+(v===0||(i%3===0&&v===40)))

function cycle(E,nu,Y,H,peak){
 const props=F.from({length:16},(_,i)=>[E,nu,Y,H][i%4])
 const residual=Math.max(0,E*peak-Y)/(E+H)
 // Sample the knee explicitly, even for a short elastic segment.
 const knee=Math.min(peak,Y/E), split=peak<=knee?40:Math.max(1,Math.min(39,Math.round(40*knee/peak)))
 const path=Array.from({length:61},(_,i)=>i<=split?knee*i/split:
  i<=40?knee+(peak-knee)*(i-split)/(40-split):peak+(residual-peak)*(i-40)/20)
 const steps=path.map(strain=>{
  const prescribed=new F(60)
  for(let i=48;i<60;i+=3)prescribed[i]=40*strain
  return {force:new F(60),prescribed}
 })
 const states=runPlastic(getGFEM(),x,cells,props,fixed,steps)
 const theory=path.map((e,i)=>E*(e-(i<=40?Math.max(0,E*e-Y)/(E+H):residual)))
 const stress=states.map(({reaction:r})=>(r[48]+r[51]+r[54]+r[57])/100)
 const error=Math.max(...stress.map((s,i)=>Math.abs(s-theory[i])))
 let set=0
 for(let i=0;i<32;i++)set+=states[60].history[7*i]/32
 if(!Number.isFinite(error+set))throw Error('Nonfinite response')
 return {states,path,stress,theory,peak,error,set,pass:error<=1e-5&&Math.abs(set-residual)<=1e-9}
}

function stop(){
 clearInterval(timer)
 timer=null
 text('Play','Play')
}
function solve(){
 stop()
 const E=num('E')*1000,nu=num('Nu'),H=num('H'),Y=num('Y'),peak=num('Peak')/100
 try{
  result=cycle(E,nu,Y,H,peak)
 }catch(e){
  text('Status','Solve failed. '+e.message+(result?' Showing the previous run.':''))
  return
 }
 const {states,stress,error,set,pass}=result
 text('Status','Solved · 40 loading and 20 unloading increments')
 text('Max',stress[40].toFixed(3)+' MPa')
 text('Set',(100*set).toFixed(5)+' %')
 $('Check').classList.toggle('warn',!pass)
 text('Check','1D check '+(pass?'passed':'failed')+' · max stress error '+error.toExponential(2)+' MPa · final force '+(stress[60]*100).toExponential(2)+' N')
 text('Yield',(peak>Y/E?'Plastic flow. ':peak===Y/E?'At yield. ':'Elastic cycle. ')+'Yield begins at '+(100*Y/E).toPrecision(4)+'% strain. '+(peak>Y/E?'The yield stress reaches '+(Y+H*set).toFixed(2)+' MPa.':'The loading and unloading curves coincide.'))
 const counts=states.map(s=>s.iterations)
 text('Newton','Newton corrections · '+counts.reduce((a,b)=>a+b,0)+' total · '+Math.max(...counts)+' maximum per increment')
 $('Play').disabled=false
 $('Time').value=40
 draw()
}
function canvas(id){
 const el=$(id),w=el.clientWidth,h=el.clientHeight,d=Math.min(devicePixelRatio,2)
 el.width=w*d;el.height=h*d
 const g=el.getContext('2d')
 g.scale(d,d)
 return [g,w,h]
}
function solid(u,peak){
 const [g,w,h]=canvas('Solid'),mag=Math.max(1,Math.floor(.15/peak))
 text('Mag','Shape ×'+mag)
 const s=Math.min(w/58,h/20)
 g.translate((w-51*s)/2,h/2+7*s)
 g.scale(s,s)
 function face(indices,m,color){
  g.beginPath()
  for(const i of indices){
   const k=i*3,a=x[k]+m*u[k],b=x[k+1]+m*u[k+1],c=x[k+2]+m*u[k+2]
   g.lineTo(a+.5*b,-c-.38*b)
  }
  g.closePath()
  if(color){g.fillStyle=color;g.fill()}
  g.stroke()
 }
 g.lineWidth=1.2/s;g.strokeStyle='#284462'
 for(let i=0;i<16;i+=4){
  face([i,i+4,i+6,i+2],mag,'#75a6cf')
  face([i+2,i+6,i+7,i+3],mag,'#b2d6f1')
 }
 face([16,17,19,18],mag,'#5684ab')
 g.strokeStyle='#182938';g.setLineDash([4/s,4/s])
 face([0,16,17,19,3,2],0)
 face([16,17,19,18],0)
}
function chart(j){
 const [g,w,h]=canvas('Chart'),{stress,theory,path,peak}=result
 const top=theory[40],bottom=h-42
 const X=e=>56+e/peak*(w-86),Y=v=>bottom-v/top*(bottom-30)
 g.font='12px Consolas, monospace';g.fillStyle='#263d51'
 g.fillText('Stress (MPa)',12,14)
 for(let i=0;i<=4;i++){
  const a=X(i*peak/4),b=Y(i*top/4)
  g.strokeStyle='#d8e1e7';g.beginPath()
  g.moveTo(a,25);g.lineTo(a,bottom);g.moveTo(56,b);g.lineTo(w-24,b);g.stroke()
  g.textAlign='right';g.fillText(String(+(i*top/4).toPrecision(4)),51,b+4)
  g.textAlign='center';g.fillText(String(+(i*peak*25).toPrecision(3)),a,bottom+16)
 }
 g.fillText('Strain (%)',w/2,h-5)
 for(const [start,end,color] of [[0,40,load],[40,60,unload]]){
  g.lineWidth=2.5;g.strokeStyle=color;g.beginPath()
  if(start&&result.set<1e-12)g.setLineDash([6,6])
  for(let i=start;i<=end;i++)g.lineTo(X(path[i]),Y(stress[i]))
  g.stroke();g.setLineDash([])
 }
 g.strokeStyle='#142c41';g.lineWidth=1.3
 for(let i=0;i<=60;i+=5){
  g.beginPath();g.arc(X(path[i]),Y(theory[i]),3.5,0,Math.PI*2);g.stroke()
 }
 g.fillStyle='#142c41';g.beginPath();g.arc(X(path[j]),Y(stress[j]),6,0,Math.PI*2);g.fill()
}
function draw(){
 if(!result||document.getElementById('coupon').hidden)return
 const j=num('Time'),state=result.states[j],v=Math.abs(result.stress[j])<1e-8?0:result.stress[j]
 text('Step',j+' / 60 · '+state.iterations+' Newton')
 text('Phase',j===60?'Unloaded':j>40?'Unloading':j===40?'Peak':j?'Loading':'Initial')
 text('Strain','ε '+(100*result.path[j]).toFixed(4)+' %')
 text('Stress','σ '+v.toFixed(2)+' MPa')
 text('Force','F '+(v/10).toFixed(3)+' kN')
 solid(state.u,result.peak)
 chart(j)
}
$('Form').onsubmit=e=>{e.preventDefault();solve()}
$('Form').oninput=()=>{stop();text('Status','Edits pending. Run cycle to update the results.')}
$('Time').oninput=()=>{stop();replay=false;draw()}
$('Play').onclick=()=>{
 if(timer)return stop()
 if(num('Time')===60||num('Time')===40)$('Time').value=0
 text('Play','Pause');draw()
 timer=setInterval(()=>{
  $('Time').value=num('Time')+1;draw()
  if(num('Time')===60)stop()
 },90)
}
for(const b of document.querySelectorAll('[data-page]'))b.addEventListener('click',()=>{
 stop()
 if(b.dataset.page==='coupon')result?draw():solve()
})
window.addEventListener('resize',draw)
if(globalThis.GFEMSources)GFEMSources.coupon=()=>{
 if(!result)return null
 const {states,path,stress,peak}=result,frame=num('Time')
 const X=Array.from({length:20},(_,i)=>x.subarray(i*3,i*3+3))
 const faces=[[0,2,3,1],[16,17,19,18]]
 for(let i=0;i<16;i+=4)for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]])
  faces.push([i+a,i+b,i+b+4,i+a+4])
 const factor=Math.max(1,Math.floor(.15/peak)),hi=Math.max(...stress)
 return {title:'Plasticity coupon',field:'Nominal axial stress',unit:'MPa',lo:0,hi,factor,
  frames:states.length,frame,closed:true,bounds:[[0,0,0],[40*(1+factor*peak),10,10]],
  note:($('Status').textContent.startsWith('Solved')?'':'Previous run · ')+'Section average from end reactions',
  get(i=frame){
   const U=X.map((_,n)=>states[i].u.subarray(3*n,3*n+3))
   const time=(i<=40?'Loading':'Unloading')+' · ε '+(100*path[i]).toFixed(4)+' %'
   return {time,triangles:GFEMSkin(X,faces,()=>Math.max(0,stress[i])/hi,U,factor)}
  }}
}
})()

