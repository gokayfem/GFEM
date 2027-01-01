;(()=>{
'use strict'
const el=id=>document.getElementById('pt'+id),D=Float64Array
const plot=el('Plot'),cursor=el('Cursor'),fields=el('Fields')
function rotated(f,x,constants){
 const out=new D(42),strain=new D([.001,0,0,0,0,0])
 return x.map(t=>{
  const c=Math.cos(t*Math.PI/180),s=Math.sin(t*Math.PI/180)
  f.call('gfem_ortho',new D([...constants,c,-s,0,s,c,0,0,0,1]),strain,out)
  return out[6]
 })
}
const models=[
 {
  x:'Axis angle · °',y:'Constrained axial stiffness C₁₁',unit:'GPa',start:0,step:1,marker:45,
  controls:[['E₁ · GPa',30,240,5,135],['E₂ = E₃ · GPa',3,30,1,10],['G₁₂ = G₁₃ · GPa',1,24,.5,5]],
  note:'Rotate the first material axis in the XY plane from the global X direction. Only εₓₓ varies. C₁₁ gives the slope of axial stress versus axial strain under this constraint. Here ν₁₂ = ν₁₃ = 0.25, ν₂₃ = 0.30 and G₂₃ = E₂ / 2.6.',
  solve(f,x,[a,b,g]){
   return rotated(f,x,[a,b,b,.25,.30,.25,g,b/2.6,g])
  }
 },
 {
  x:'Time · s',y:'Shear stress',unit:'MPa',start:0,step:.05,marker:40,
  controls:[['Equilibrium G∞ · MPa',0,200,5,40],['Branch G₁ · MPa',10,400,5,180],['Relaxation τ₁ · s',.1,5,.1,1.5]],
  note:'Engineering shear strain rises linearly from zero to 1% in 0.25 s, then holds steady. The Maxwell branch relaxes while the equilibrium spring continues to carry 0.01 × G∞.',
  solve(f,x,p){
   const out=new D(x.length)
   f.call('gfem_relax',new D(p),x,x.map(t=>.01*Math.min(1,t/.25)),out)
   return out
  }
 },
 {
  x:'Axial stretch λ',y:'Nominal axial stress P₁₁',unit:'MPa',start:.6,step:.01,marker:90,
  controls:[['Young’s modulus E · MPa',1,50,.5,10],['Poisson ratio ν',0,.49,.01,.35]],
  note:'The deformation gradient is diagonal with stretches λ, 1, 1. Both transverse dimensions stay fixed. The curve gives force per original area for a compressible neo-Hookean solid. Stretch below 1 produces compression.',
  solve(f,x,[e,nu]){
   const out=new D(91)
   return x.map(t=>{
    f.call('gfem_neo',new D([e,nu,t,0,0,0,1,0,0,0,1]),out)
    return out[1]
   })
  }
 }
]
const library={...models[0],controls:[],marker:0,solve:(f,x)=>rotated(f,x,library.constants)}
models.push(library)
function checkCard(c){
 try{Cards.check(c)}catch(e){return e.message}
 const p=c.props
 return p.ortho||p.E&&Number.isFinite(p.nu)?'':'Select an isotropic or orthotropic elastic solid.'
}
globalThis.catalogTargets.points={
 label:()=> 'Material response',
 hint:()=> 'Plots constrained axial stiffness as the material axes rotate in the XY plane.',
 check:checkCard,
 apply(c){
  const reason=checkCard(c)
  if(reason)throw Error(reason)
  const {E,nu,ortho}=c.props
  if(ortho){
   // E and G arrive in MPa. Poisson ratios are dimensionless.
   library.constants=ortho.map((v,i)=>i>=3&&i<6?v:v/1000)
  }else{
   const e=E/1000,g=e/(2*(1+nu))
   library.constants=[e,e,e,nu,nu,nu,g,g,g]
  }
  el('Card').textContent=c.name+' · '+c.origin
  const summary=document.createElement('p')
  summary.textContent=ortho?library.constants.map((v,i)=>Cards.axes[i]+' = '+format(v)+(i>=3&&i<6?'':' GPa')).join(' · '):
   'E = '+format(E/1000)+' GPa · ν = '+format(nu)
  el('Card').append(summary)
  library.note='Only axial strain εₓₓ varies. All other strains are zero. '+(ortho?
   'At 0° material axis 1 aligns with X. At 90° axis 2 lies along X.':
   'Isotropic stiffness is independent of angle. Constraining lateral strain gives C₁₁ = E(1−ν)/[(1+ν)(1−2ν)].')
  el('Library').disabled=false
  el('Model').value='library'
  reset()
 }
}
let model,x,y
const format=v=>Number(v.toPrecision(4)).toString()
function draw(){
 if(!y)return
 const i=+cursor.value
 el('State').textContent=format(x[i])
 el('Value').textContent=format(y[i])+' '+model.unit
 const d=devicePixelRatio||1,w=plot.clientWidth,h=plot.clientHeight
 plot.width=w*d;plot.height=h*d
 const c=plot.getContext('2d'),l=66,r=w-28,b=h-35
 c.scale(d,d)
 const lo=Math.min(0,...y),hi=Math.max(...y)
 const px=j=>l+(r-l)*j/180,py=v=>b-(b-22)*(v-lo)/(hi-lo)
 c.font='13px Consolas, monospace'
 c.textAlign='right'
 c.fillStyle='#263d51'
 for(let j=0;j<=4;j++){
  const v=lo+(hi-lo)*j/4
  c.fillText(format(v),l-8,py(v)+4)
  c.fillRect(l,py(v),r-l,.35)
 }
 c.fillRect(l,py(0),r-l,1)
 c.textAlign='center'
 for(let j=0;j<=180;j+=w<450?45:30)c.fillText(format(x[j]),px(j),b+22)
 c.beginPath()
 y.forEach((v,j)=>c.lineTo(px(j),py(v)))
 c.lineWidth=3;c.strokeStyle='#1265ad';c.stroke()
 c.fillStyle='#ca5117'
 c.fillRect(px(i),15,1,b-15)
 c.beginPath();c.arc(px(i),py(y[i]),5,0,2*Math.PI);c.fill()
}
function update(){
 const p=Array.from(fields.querySelectorAll('input'),input=>{
  input.previousElementSibling.lastElementChild.textContent=input.value
  return +input.value
 })
 try{
  y=model.solve(getGFEM(),x,p)
  el('Error').textContent=''
  draw()
 }catch(e){
  y=null;plot.width=plot.width
  el('State').textContent=el('Value').textContent=''
  el('Error').textContent=e.message
 }
}
function reset(){
 model=models[el('Model').selectedIndex]
 el('Card').hidden=model!==library
 el('Reset').textContent=model===library?'Reset angle':'Reset preset'
 x=D.from({length:181},(_,i)=>model.start+i*model.step)
 cursor.value=model.marker
 el('X').textContent=model.x
 el('Y').textContent=model.y+' · '+model.unit
 el('Note').textContent=model.note
 fields.innerHTML=model.controls.map(([name,min,max,step,val],i)=>
  '<label for=ptP'+i+'>'+name+'<output for=ptP'+i+'></output></label>'+
  '<input type=range id=ptP'+i+' min='+min+' max='+max+' step='+step+' value='+val+'>').join('')
 update()
}
el('Model').onchange=el('Reset').onclick=reset
fields.oninput=update
cursor.oninput=draw
document.querySelector('[data-page=points]').addEventListener('click',()=>model?update():reset())
window.addEventListener('resize',()=>{if(!document.getElementById('points').hidden)draw()})
if(globalThis.GFEMSources)GFEMSources.points=()=>y?gfemResponseChart({
 title:el('Model').selectedOptions[0].textContent,field:model.y,unit:model.unit,
 axis:model.x,x,ys:[y],frame:+cursor.value,lo:Math.min(0,...y),hi:Math.max(...y)
}):null
})()
