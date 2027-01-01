;globalThis.makeHistoryView=function(el,refresh){
 'use strict'
 const bar=document.createElement('div'),quantity=el('quantity')
 bar.className='econtrol'
 bar.id='elhistory'
 bar.hidden=true
 bar.style.cssText='font-size:12px;font-variant-numeric:tabular-nums;row-gap:3px'
 bar.innerHTML=`
  <button type="button" style="width:56px">Play</button>
  <input type="range" min="0" step="1" aria-label="History frame" style="flex:1 1 95px;accent-color:#145a92;padding:0">
  <span></span>
  <select aria-label="History response" style="max-width:160px"></select>
  <svg viewBox="0 0 146 34" role="img" aria-label="Maximum displacement by frame" style="margin:0;width:146px;height:34px;background:white">
   <polyline fill="none" stroke="#145a92" stroke-width="1.6"/>
   <circle r="3" fill="#b84213"/>
  </svg>
  <span></span>
  <div style="flex-basis:100%;color:#435c75">The solution summary and exported element fields refer to the final frame.</div>`
 el('tools').after(bar)
 const play=bar.querySelector('button'),slider=bar.querySelector('input')
 const response=bar.querySelector('select'),chart=bar.querySelector('svg')
 const [label,peak]=bar.querySelectorAll('span')
 const line=bar.querySelector('polyline'),dot=bar.querySelector('circle')
 const format=x=>String(+x.toPrecision(5))
 let frames=[],points=[],index=0,timer=null,empty=[],hard=false,independent=false
 const axes=['X','Y','Z']
 const metrics=[
  ['u','Max |u|','mm',f=>f.U.reduce((m,u)=>Math.max(m,Math.hypot(u[0],u[1],u[2])),0)],
  ...axes.map((axis,k)=>['support'+axis,'Σ support '+axis,'N',f=>f.R.reduce((s,r)=>s+r[k],0)])
 ]
 const contact=[
  ['work','Friction work','N·mm',f=>f.contact.frictionWork],
  ...axes.map((axis,k)=>['force'+axis,'Obstacle '+axis,'N',f=>f.contact.reaction[k]]),
  ...axes.map((axis,k)=>['shear'+axis,'Shear '+axis,'N',f=>f.contact.friction[k]]),
  ['maxShear','Max shear','MPa',f=>f.contact.maxShear],
  ['pressure','Max pressure','MPa',f=>f.contact.maxPressure]
 ]
 let metric
 function plot(){
  metric=[...metrics,...contact].find(([key])=>key===response.value)
  const values=frames.map(metric[3]),last=frames.length-1
  const low=values.reduce((a,b)=>Math.min(a,b),0),high=values.reduce((a,b)=>Math.max(a,b),0)
  points=values.map((value,i)=>({value,x:last?4+138*i/last:73,y:30-26*(value-low)/(high-low||1)}))
  chart.setAttribute('aria-label',metric[1]+' by frame in '+metric[2])
  line.setAttribute('points',points.map(p=>p.x+','+p.y).join(' '))
 }
 response.onchange=()=>{plot();select(index)}
 function fields(earlier){
  quantity.disabled=earlier&&!hard
  for(const option of quantity.options)
   option.disabled=option.value==='meanP'?!hard:earlier&&option.value!=='u'
  if(quantity.selectedOptions[0]?.disabled)quantity.value='u'
 }
 function pause(){
  clearInterval(timer)
  timer=null
  play.textContent='Play'
 }
 function select(i){
  index=i
  slider.value=i
  const f=frames[i],p=points[i]
  const state=f.time!=null?format(f.time)+' s':(independent?'Independent loads':'Load × '+format(f.factor))+
   (f.supportFactor!=null&&(independent||f.supportFactor!==f.factor)?' · Support × '+format(f.supportFactor):'')
  label.textContent=(i+1)+' / '+frames.length+' · '+state
  slider.setAttribute('aria-valuetext',label.textContent)
  peak.textContent=metric[1]+' '+format(p.value)+' '+metric[2]
  dot.setAttribute('cx',p.x)
  dot.setAttribute('cy',p.y)
  fields(i<frames.length-1)
  if(i===frames.length-1)pause()
 }
 slider.oninput=()=>{
  pause()
  select(+slider.value)
  refresh()
 }
 play.onclick=()=>{
  if(timer!==null)return pause()
  if(index===frames.length-1){select(0);refresh()}
  play.textContent='Pause'
  timer=setInterval(()=>{select(index+1);refresh()},120)
 }
 function reset(result){
  pause()
  frames=(result?.transient||result?.steps)?.frames||[]
  hard=result?.steps?.method==='hard'
  independent=!!result?.steps?.independent
  fields(false)
  bar.hidden=!frames.length
  empty=[]
  points=[]
  if(bar.hidden)return
  empty=result.results.map(()=>({samples:[],energy:null,peak:null}))
  const last=frames.length-1
  play.disabled=slider.disabled=!last
  slider.max=last
  response.replaceChildren()
  for(const [key,name] of hard?[...metrics,...contact]:metrics)response.add(new Option(name,key))
  plot()
  select(last)
 }
 function display(result){
  if(!result||index>=frames.length-1)return result
  const {U,R,residual,contact:frameContact}=frames[index]
  return {...result,U,R,residual,frameContact,energy:null,results:empty}
 }
 return {reset,display}
}

