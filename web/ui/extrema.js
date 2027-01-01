// Index the actual samples. Palette limits may be symmetric or span a whole
// time history, and quadratic interpolation may exceed the nodal range.
function fieldExtrema(samples){
 let min=-1,max=-1
 for(let i=0;i<samples.length;i++){
  const value=samples[i]
  if(!Number.isFinite(value))continue
  if(min<0||value<samples[min])min=i
  if(max<0||value>samples[max])max=i
 }
 if(min<0)return []
 return min===max?[[min,'Min = Max']]:[[min,'Min'],[max,'Max']]
}

function makeFieldExtrema(el,peel,rebuild,formatSample){
 const toggle=document.createElement('button')
 toggle.type='button'
 toggle.id=el('fit').id.slice(0,-3)+'Extrema'
 toggle.textContent='Min/Max'
 if(typeof commandIcon==='function')toggle.insertAdjacentHTML('afterbegin',commandIcon('extrema',16))
 toggle.setAttribute('aria-pressed','false')
 toggle.disabled=true
 peel.after(toggle)
 let enabled=false,marks=[],description
 toggle.onclick=()=>{enabled=!enabled;rebuild()}
 function update(qty,samples,top,res,cut,range){
  const nodal=qty==='u',cell=qty==='vm'||qty==='fluidP'
  const available=!!range&&!cut&&(cell||nodal&&!!(res?.field||res?.U))
  marks=[]
  if(available&&enabled){
   for(const [i,tag] of fieldExtrema(samples)){
    const e=cell&&top.cells[i]
    // Cell peaks have no recorded spatial location within the element.
    const nodes=nodal?[i]:e.ns.slice(0,e.t.corners)
    marks.push({
     nodes,label:tag+' · '+(nodal?'Node ':'Element ')+(i+1),
     sample:samples[i],
     color:tag==='Min'?'#1669a2':tag==='Max'?'#b33d26':'#465e76'
    })
   }
  }
  const active=marks.length>0
  if(toggle.disabled===available)toggle.disabled=!available
  if(toggle.getAttribute('aria-pressed')!==String(active)){
   toggle.setAttribute('aria-pressed',String(active))
   toggle.style.background=active?'#d2eafb':''
  }
  description=cut?'Turn off Peel to show whole-model extrema.':!available?
   'Choose displacement, temperature, mode shape, cell pressure or peak von Mises.':
   (nodal?'Nodal samples only.':'Cell values. Leaders point to the average of element corners.')+
   ' Current frame, full mesh, first match for ties. Display numbers start at 1.'
  refreshUnits()
 }
 function refreshUnits(){
  for(const mark of marks)mark.value=formatSample(mark.sample)
  const title=[description,...marks.map(m=>m.label+' · '+m.value)].join('\n')
  if(toggle.title!==title)toggle.title=title
 }
 function paint(g,project,w,h){
  if(!marks.length)return
  const compact=w<420||h<290
  const left=compact?92:136,right=w-8
  const top=compact?54:72,bottom=h-44
  const height=compact?34:40,gap=6
  const width=Math.min(compact?120:144,right-left)
  if(width<90||bottom-top<marks.length*(height+gap)||w<312&&h<250){
   // Very short views cannot fit two leaders. Keep both readouts together.
   if(width<68||bottom-top<36)return
   g.save()
   g.font='600 11px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif'
   g.fillStyle='#ffffffed'
   g.fillRect(left,top,width,36)
   marks.forEach(({label,value,color},i)=>{
    g.fillStyle=color
    g.fillText(label+' · '+value,left+3,top+14+16*i,width-6)
   })
   g.restore()
   return
  }
  const clamp=(x,l,r)=>Math.max(l,Math.min(x,r))
  const boxes=[]
  g.save()
  for(const mark of marks){
   let x=0,y=0
   for(const id of mark.nodes){
    const p=project(id)
    x+=p[0]/mark.nodes.length;y+=p[1]/mark.nodes.length
   }
   // Prefer a short diagonal leader, keeping clear of the legend, cube,
   // bottom-right triad, scale bar and any label already placed.
   const limit=right-112-width
   let best,score=Infinity
   for(const dx of [32,-32-width,-width/2,left-x,limit-x]){
    const l=clamp(x+dx,left,right-width)
    const lo=l>limit&&w>=350&&h>=235?Math.max(top,136):top,hi=l>limit?bottom-64-height:bottom-height
    if(hi<lo)continue
    for(const dy of [-height-24,24,-height/2,lo-y,hi-y]){
     const t=clamp(y+dy,lo,hi)
     if(boxes.some(b=>Math.abs(b.l-l)<width+gap&&Math.abs(b.t-t)<height+gap))continue
     const tx=clamp(x,l,l+width),ty=clamp(y,t,t+height)
     const d=Math.hypot(x-tx,y-ty)
     const cost=Math.abs(d-39)+(d<12?200:0)
     if(cost<score){score=cost;best={l,t,tx,ty}}
    }
   }
   if(!best)continue
   boxes.push({...best,...mark})
   const {tx,ty}=best
   g.beginPath();g.moveTo(tx,ty);g.lineTo(x,y)
   g.strokeStyle='white';g.lineWidth=3;g.stroke()
   g.strokeStyle=mark.color;g.lineWidth=1.4;g.stroke()
   g.beginPath();g.arc(x,y,4,0,Math.PI*2)
   g.fillStyle=mark.color;g.fill()
   g.strokeStyle='white';g.lineWidth=1.5;g.stroke()
  }
  for(const {l,t,label,value,color} of boxes){
   g.beginPath();g.roundRect(l,t,width,height,4)
   g.fillStyle='#fffffffa';g.fill()
   g.strokeStyle='#8196aa';g.lineWidth=1;g.stroke()
   g.fillStyle=color;g.fillRect(l+1,t+4,3,height-8)
   g.font=compact?'600 11px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif':'600 12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif'
   g.fillText(label,l+10,t+(compact?13:16),width-16)
   g.fillStyle='#152c40';g.font=compact?'12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif':'600 14px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif'
   g.fillText(value,l+10,t+height-6,width-16)
  }
  g.restore()
 }
 return {update,paint,refreshUnits}
}
