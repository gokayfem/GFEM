;(()=>{
'use strict'
// Exact symmetry reduction of this bar's lumped Hex8 equations. Every
// section has one temperature. Divide its balance by the tributary volume
// and normalize the diagonal before calling the Blood band solver.
function lumpedBar(rt,hot,conductivity,capacity){
 const N=13,dt=1,dx=10
 const r=(conductivity/1000)*dt/(capacity*dx*dx)
 if(!(r>0&&Number.isFinite(1+2*r)))throw Error('Thermal diffusivity outside numerical range.')
 const weight=1/(1+2*r),off=-r*weight
 const matrix=new Float64Array(2*N),factor=new Float64Array(2*N)
 const fixed=new Uint32Array(N),ends=new Float64Array(N)
 const rhs=new Float64Array(N),zero=new Float64Array(N),out=new Float64Array(181*N)
 for(let i=0;i<N;i++){
  matrix[2*i]=1
  if(i)matrix[2*i+1]=off
 }
 fixed[0]=fixed[N-1]=1
 ends[0]=hot;ends[N-1]=20
 out.fill(20,0,N);out[0]=hot
 rt.call('gfem_prepare',matrix,fixed,factor)
 for(let j=1;j<=180;j++){
  for(let i=1;i<N-1;i++)rhs[i]=weight*out[(j-1)*N+i]
  rt.call('gfem_rhs',matrix,factor,fixed,zero,rhs,ends,out.subarray(j*N,(j+1)*N))
 }
 return out
}
if(typeof module!=='undefined'){module.exports=lumpedBar;return}
const el=id=>document.getElementById('ht'+id)
const {X,H,Q}=mesh(false,12),D=Float64Array,I=Uint32Array
const x=new D(X.flat()),h=new I(H.flat()),n=X.length,nd=x.length
const w=3*(1+Math.max(...H.map(c=>Math.max(...c)-Math.min(...c))))
const k=new D(nd*w),g=new D(H.length*200),b=new D(nd),fac=new D(k.length)
const props=new D(4*H.length)
const fields={E:el('E'),nu:el('Nu'),rho:el('Rho'),alpha:el('Alpha'),k:el('K'),cp:el('Cp')}
const readMaterial=()=>Object.fromEntries(Object.entries(fields).map(([p,input])=>[p,input.valueAsNumber]))
const initialMaterial={name:'Illustrative bar',props:readMaterial()}
let selected=initialMaterial
function checkMaterial(p){
 const missing=Object.keys(fields).filter(key=>!Number.isFinite(p?.[key]))
 if(missing.length)return 'Thermal requires finite values for '+missing.join(', ')+'.'
 if(p.E<=0||p.rho<=0||p.k<=0||p.cp<=0)return 'Modulus, density, conductivity and specific heat must be positive.'
 if(p.nu<=-1||p.nu>=.5)return 'Poisson’s ratio must be between −1 and 0.5, excluding both limits.'
 return ''
}
function applyMaterial(c){
 const reason=checkMaterial(c.props)
 if(reason)throw Error(reason)
 pause()
 selected=c
 for(const [p,input] of Object.entries(fields))input.value=c.props[p]
 update()
}
globalThis.catalogTargets.heat={label:()=> 'Thermal bar',check:c=>checkMaterial(c.props),apply:applyMaterial}
el('Reset').onclick=()=>applyMaterial(initialMaterial)
const states=new D(181*n),plot=el('Plot'),time=el('Time')
let key,timer
function build(){
 getGFEM().call('gfem_build',x,h,props,k,new D(0),b,g)
}
function diffuse(hot,{k:conductivity,rho,cp}){
 // Convert tonnes to kg for the capacity per cubic millimetre.
 const capacity=rho*1000*cp
 const method=el('Method').value
 const next=[method,hot,conductivity,capacity].join(',')
 if(key===next)return
 key=null
 if(method==='lumped'){
  const sections=lumpedBar(getGFEM(),hot,conductivity,capacity)
  for(let i=0;i<sections.length;i++)states.fill(sections[i],i*9,i*9+9)
 }else{
  build()
  const initial=new D(X.map(([s])=>s===0?hot:20))
  const fixed=new I(X.map(([s])=>+(s===0||s===120)))
  // Watts, mm, seconds. Capacity in J/(mm³ K).
  const thermal=new D(H.flatMap(()=>[conductivity/1000,capacity]))
  getGFEM().call('gfem_thermal',h,g,thermal,fixed,initial,new D(n),new D([1,1]),states)
 }
 // Check every node and time, since the displayed section means can hide extrema.
 let low=0,high=0
 for(let i=0;i<states.length;i++){
  if(states[i]<states[low])low=i
  if(states[i]>states[high])high=i
 }
 const outside=[low,high].filter(i=>states[i]<20-1e-8||states[i]>hot+1e-8)
 el('Envelope').textContent=states[low].toFixed(2)+' – '+states[high].toFixed(2)+' °C'
 const extrema=outside.map(i=>states[i].toFixed(2)+' °C at '+Math.floor(i/n)+' s')
 el('Range').textContent=outside.length?
  'Mesh warning. Nodal temperature outside 20–'+hot+' °C during this run ('+extrema.join(', ')+'). The coarse mesh can distort temperatures and thermal stresses.':''
 key=next
}
function mechanics(T,alpha){
 H.forEach((cell,i)=>props[i*4+2]=alpha*1e-6*(cell.reduce((a,j)=>a+T[j],0)/8-20))
 build()
 const f=getGFEM(),fix=new I(nd),u=new D(nd),internal=new D(nd)
 // Anchor the root center and remove rotation about X at the +Y edge.
 fix[3*4+1]=fix[3*4+2]=fix[3*7+2]=1
 function solveCase(){
  f.call('gfem_prepare',k,fix,fac)
  f.call('gfem_rhs',k,fac,fix,b,new D(nd),new D(nd),u)
 }
 // Three noncollinear axial pins remove the last rigid modes.
 for(const i of [4,7,5])fix[3*i]=1
 solveCase()
 let length=0
 // Integrate the bilinear end faces with their tributary areas.
 const weights=[1,2,1,2,4,2,1,2,1]
 for(let i=0;i<9;i++)length+=weights[i]*(u[3*(n-9+i)]-u[3*i])/16
 for(let i=0;i<9;i++)fix[3*i]=fix[3*(n-9+i)]=1
 solveCase()
 f.call('gfem_sample',h,props,g,u,internal,new D(H.length*64+1))
 let force=0
 for(let i=n-9;i<n;i++)force+=internal[3*i]
 return {length,force}
}
function draw(values,hot){
 const W=plot.clientWidth,L=58,R=W-24,B=plot.clientHeight-40,d=devicePixelRatio||1
 plot.width=W*d;plot.height=plot.clientHeight*d
 const c=plot.getContext('2d'),px=i=>L+(R-L)*i/12,py=t=>B-(B-55)*(t-20)/(hot-20)
 c.scale(d,d)
 c.font='13px Consolas,monospace'
 c.fillStyle='#263d51'
 c.textAlign='right'
 for(let j=0;j<=5;j++){
  const t=20+(hot-20)*j/5
  c.fillText(String(+t.toFixed(1)),L-7,py(t)+4)
  c.fillRect(L,py(t),R-L,.35)
 }
 c.textAlign='center'
 for(let i=0;i<=12;i+=W<430?3:2)c.fillText(i*10,px(i),B+17)
 c.fillText('Position · mm',(L+R)/2,B+36)
 c.strokeStyle='#647689';c.setLineDash([6,5])
 c.beginPath();c.moveTo(L,55);c.lineTo(R,B);c.stroke();c.setLineDash([])
 const color=t=>'hsl('+(204-187*(t-20)/(hot-20))+',75%,40%)'
 const grad=c.createLinearGradient(L,0,R,0)
 values.forEach((t,i)=>grad.addColorStop(i/12,color(t)))
 c.fillStyle=c.strokeStyle=grad
 c.fillRect(L,6,R-L,27)
 c.beginPath()
 values.forEach((t,i)=>{
  c.lineTo(px(i),py(t))
  c.fillStyle='#10243480';c.fillRect(px(i),6,1,27)
 })
 c.lineWidth=2.5;c.stroke()
 values.forEach((t,i)=>{
  c.beginPath();c.arc(px(i),py(t),3.6,0,2*Math.PI)
  c.fillStyle=color(t);c.fill()
 })
}
function pause(){
 clearInterval(timer);timer=null;el('Play').textContent='Play'
}
function update(){
 const hot=+el('Hot').value,step=+time.value,p=readMaterial()
 const edited=Object.keys(fields).some(key=>p[key]!==selected.props[key])
 el('Source').textContent=[selected.origin,selected.name,edited?'Modified':''].filter(Boolean).join(' · ')
 el('Temp').textContent=hot+' °C'
 el('Clock').textContent=step+' / 180 s'
 try{
  const reason=checkMaterial(p)
  if(reason)throw Error(reason)
  const cellProps=[p.E,p.nu,0,p.rho]
  for(let i=0;i<H.length;i++)props.set(cellProps,i*4)
  diffuse(hot,p)
  const T=states.subarray(step*n,(step+1)*n)
  const profile=Array.from({length:13},(_,i)=>T.subarray(9*i,9*i+9).reduce((s,v)=>s+v,0)/9)
  const {length,force}=mechanics(T,p.alpha)
  draw(profile,hot)
  el('Near').textContent=profile[2].toFixed(2)+' °C'
  el('Mid').textContent=profile[6].toFixed(2)+' °C'
  el('Length').textContent=(1000*length).toFixed(2)+' µm'
  el('Force').textContent=(force/1000).toFixed(2)+' kN'
  el('Stress').textContent=(force/960).toFixed(2)+' MPa'
  el('Results').hidden=false;el('Error').textContent=''
  el('Range').hidden=!el('Range').textContent
 }catch(e){
  pause();el('Results').hidden=true;el('Range').hidden=true;plot.width=plot.width;el('Error').textContent=e.message
 }
}
for(const input of [el('Hot'),...Object.values(fields),time])input.oninput=()=>{pause();update()}
el('Method').onchange=()=>{pause();update()}
el('Play').onclick=()=>{
 if(timer)return pause()
 if(+time.value===180)time.value=0
 el('Play').textContent='Pause'
 timer=setInterval(()=>{
  time.value=+time.value+1
  update()
  if(+time.value===180)pause()
 },80)
 update()
}
for(const btn of document.querySelectorAll('[data-page]'))btn.addEventListener('click',()=>{
 pause()
 if(btn.dataset.page==='heat')update()
})
window.addEventListener('resize',()=>{if(!document.getElementById('heat').hidden)update()})
if(globalThis.GFEMSources)GFEMSources.heat=()=>{
 if(!key||el('Results').hidden)return null
 const data=states.slice(),faces=Q.map(q=>q.nodes),frame=+time.value
 const lo=Math.min(...data),hi=Math.max(...data)
 return {title:'Thermal bar',field:'Temperature',unit:'°C',lo,hi,factor:0,frames:data.length/n,
  frame,closed:true,note:el('Range').textContent,
  get(i=frame){
   return {time:i+' s',triangles:GFEMSkin(X,faces,j=>(data[i*n+j]-lo)/(hi-lo||1))}
  }}
}
})()

