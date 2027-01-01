globalThis.drawPrintSection=function(canvas,{segments=[],hatch=[],travel=[],closed,area},bounds){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 const ctx=canvas.getContext('2d'),d=Math.min(2,globalThis.devicePixelRatio||1)
 canvas.width=Math.round(w*d)
 canvas.height=Math.round(h*d)
 ctx.scale(d,d)
 ctx.fillStyle='#f7fafc'
 ctx.fillRect(0,0,w,h)
 ctx.font='12px "Source Sans 3 Variable", "Segoe UI", sans-serif'
 ctx.textBaseline='middle'
 ctx.fillStyle='#344f68'
 const [xmin,ymin,xmax,ymax]=bounds||[]
 const dx=xmax-xmin,dy=ymax-ymin
 if(!Number.isFinite(dx+dy)||dx<0||dy<0||w<100||h<100)return

 // Keep the same XY transform across all layers, including empty ones.
 const scale=Math.min((w-48)/(dx||1),(h-88)/(dy||1))
 const x=v=>w/2+(v-xmin-dx/2)*scale
 const y=v=>h/2-(v-ymin-dy/2)*scale
 const target=Math.min(72,w/5)/scale
 const unit=10**Math.floor(Math.log10(target))
 const step=unit*[5,2,1].find(n=>n*unit<=target)
 const grid=(map,origin,limit,vertical)=>{
  const pitch=step*scale,start=map(origin-origin%step)
  for(let p=(start%pitch+pitch)%pitch;p<limit;p+=pitch){
   if(vertical){ctx.moveTo(p,28);ctx.lineTo(p,h-28)}
   else{ctx.moveTo(0,p);ctx.lineTo(w,p)}
  }
 }
 ctx.save()
 ctx.beginPath()
 ctx.rect(0,28,w,h-56)
 ctx.clip()
 ctx.beginPath()
 grid(x,xmin,w,true)
 grid(y,ymin,h,false)
 ctx.strokeStyle='#dce6ed'
 ctx.stroke()
 const paths=(lines,color,width,dash=[])=>{
  ctx.strokeStyle=color
  ctx.lineWidth=width
  ctx.setLineDash(dash)
  ctx.beginPath()
  for(const [[ax,ay],[bx,by]] of lines){
   ctx.moveTo(x(ax),y(ay))
   ctx.lineTo(x(bx),y(by))
  }
  ctx.stroke()
 }
 ctx.lineCap='round'
 paths(hatch,'#13958d',1.15)
 paths(travel,'#c36a19',1.2,[4,4])
 const edge=closed===false?'#b64231':'#125998'
 paths(segments,edge,2)
 ctx.restore()

 const label=closed===false?'Open section':closed===true?'Closed section':'Toolpath'
 const empty=!segments.length&&!hatch.length&&!travel.length
 ctx.fillStyle=empty?'#344f68':edge
 ctx.fillText(empty?'Empty layer':label,12,14)
 if(w>=280&&closed===true&&Number.isFinite(area)&&!empty){
  ctx.textAlign='right'
  ctx.fillText(+area.toPrecision(6)+' mm²',w-12,14)
  ctx.textAlign='left'
 }
 const pitch=step*scale
 ctx.fillStyle='#344f68'
 ctx.fillRect(12,h-15,pitch,2)
 for(const p of [12,12+pitch])ctx.fillRect(p,h-18,1,9)
 ctx.fillText(+step.toPrecision(2)+' mm',20+pitch,h-14)
 let right=w-12
 for(const [lines,color,name] of [[travel,'#c36a19','Travel'],[hatch,'#13958d','Infill']]){
  const left=right-ctx.measureText(name).width
  if(!lines.length||left<110+pitch)continue
  ctx.fillStyle=color
  ctx.fillRect(left-18,h-15,13,2)
  ctx.fillStyle='#344f68'
  ctx.fillText(name,left,h-14)
  right=left-34
 }
}
