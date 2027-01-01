;globalThis.makeModeView=function(el,refresh){
 'use strict'
 const bar=document.createElement('div')
 bar.className='econtrol'
 bar.id='elmodebar'
 bar.hidden=true
 bar.innerHTML='<button type="button">Animate</button><label>Mode <select aria-label="Vibration mode"></select></label><input type="range" aria-label="Modal phase" min="0" max="360" step="1" value="0"><span></span><span>Display speed · 1 cycle / 2 s</span>'
 el('tools').after(bar)
 const play=bar.querySelector('button'),pick=bar.querySelector('select')
 const phase=bar.querySelector('input'),angle=bar.querySelector('span')
 const format=x=>String(+x.toPrecision(6))
 let token,modal,rows=[]
 function stop(){
  cancelAnimationFrame(token)
  token=undefined
  play.textContent='Animate'
 }
 function step(){angle.textContent=phase.value+'°';refresh()}
 phase.oninput=()=>{stop();step()}
 play.onclick=()=>{
  if(token!=null)return stop()
  const start=performance.now()-Number(phase.value)*2000/360
  play.textContent='Pause'
  function tick(now){
   if(!bar.offsetWidth)return stop()
   const next=Math.round((Math.max(0,now-start)*.18)%360)
   if(next!==Number(phase.value)){phase.value=next;step()}
   token=requestAnimationFrame(tick)
  }
  token=requestAnimationFrame(tick)
 }
 function mark(){
  rows.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===pick.selectedIndex)))
 }
 pick.onchange=()=>{stop();phase.value=0;mark();step()}
 function reset(result){
  stop()
  modal=result?.modal
  bar.hidden=!modal
  el('quantity').hidden=el('mag').hidden=!!modal
  rows=[]
  if(!modal)return
  el('quantity').value='u'
  pick.replaceChildren()
  modal.modes.forEach((m,i)=>pick.add(new Option((i+1)+'   ·   '+format(m.frequency)+' Hz',i)))
  phase.value=0
  angle.textContent='0°'
 }
 function summary(out,make,axisymmetric){
  const head=make(out,'div','','efreq')
  for(const s of ['Mode','Hz',axisymmetric?'r %':'X %',axisymmetric?'z %':'Y %',axisymmetric?'':'Z %'])make(head,'b',s)
  rows=modal.modes.map((m,i)=>{
   const row=make(out,'button','','efreq')
   const values=(m.effectiveMass??[0,0,0]).map((mass,j)=>{
    const total=modal.totalMass?.[j]
    return total?(100*mass/total).toFixed(1):'—'
   })
   for(const s of [i+1,format(m.frequency),...values])make(row,'span',s)
   row.onclick=()=>{pick.value=i;pick.onchange()}
   return row
  })
  mark()
  make(out,'small','Effective modal mass as a percentage of total mass along each axis. Click a row to inspect its mode.')
  if(axisymmetric)make(out,'small','The radial reference field expands outwards. It does not translate the part horizontally.')
  make(out,'small','Colors show relative translation. The displayed amplitude and playback speed are illustrative. Results JSON retains the mass-normalized vectors.')
 }
 function display(result){
  if(!modal)return result
  const m=modal.modes[pick.selectedIndex]
  return {...result,U:m.U,oscillation:Math.cos(Number(phase.value)*Math.PI/180)}
 }
 return {summary,reset,display,stop}
}
