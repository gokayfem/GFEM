function projectChart(canvas,readout){
 let cursor,onSeek,data=[],label='',samples=[],lo,hi,min,max
 const format=n=>String(+n.toPrecision(5))
 const trace=document.createElement('canvas')
 const ctx=canvas.getContext('2d'),background=trace.getContext('2d')
 const top=11
 let cachedWidth,cachedHeight,cachedRatio
 function line(ctx,a,b,c,d,color='#dae5ee'){
  ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke()
 }
 function point(ctx,a,b,color,r){
  ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
 }
 function paintTrace(ctx,w,h){
  const left=84,right=w-45,bottom=h-38
  const x=v=>left+(v-min)/(max-min)*(right-left)
  const y=v=>bottom+(v-lo)/(hi-lo)*(top-bottom)
  ctx.font='12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif';ctx.fillStyle='#344f68'
  ctx.textAlign='right'
  for(let i=0;i<=4;i++){
   const v=lo+(hi-lo)*i/4
   line(ctx,left,y(v),right,y(v));ctx.fillText(format(v),left-7,y(v)+4)
  }
  ctx.textAlign='center'
  const steps=w>750?8:4
  for(let i=0;i<=steps;i++){
   const v=min+(max-min)*i/steps
   line(ctx,x(v),top,x(v),bottom);ctx.fillText(format(v),x(v),bottom+15)
  }
  ctx.fillText(label,(left+right)/2,h-4)
  samples=data.map(([a,b])=>[x(a),y(b)])
  ctx.lineWidth=1.8;ctx.strokeStyle='#146ca6';ctx.beginPath()
  for(const [a,b] of samples)ctx.lineTo(a,b)
  ctx.stroke()
  if(samples.length<45)for(const [a,b] of samples)point(ctx,a,b,'#146ca6',3)
 }
 function draw(marker){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h||!data.length)return
  const d=Math.min(devicePixelRatio,2),bottom=h-38
  if(w!==cachedWidth||h!==cachedHeight||d!==cachedRatio){
   canvas.width=trace.width=w*d
   canvas.height=trace.height=h*d
   background.scale(d,d)
   paintTrace(background,w,h)
   cachedWidth=w;cachedHeight=h;cachedRatio=d
  }
  // Copy at native resolution, including transparent pixels under old markers.
  ctx.setTransform(1,0,0,1,0,0)
  ctx.globalCompositeOperation='copy'
  ctx.drawImage(trace,0,0)
  ctx.globalCompositeOperation='source-over'
  ctx.scale(d,d)
  if(samples[cursor]){
   const [a,b]=samples[cursor]
   ctx.lineWidth=1;line(ctx,a,top,a,bottom,'#13779c')
   point(ctx,a,b,'white',6);point(ctx,a,b,'#005983',4)
  }
  if(marker!=null&&samples[marker]){
   const [a,b]=samples[marker]
   ctx.lineWidth=1;line(ctx,a,top,a,bottom,'#827054');point(ctx,a,b,'#a5560b',4)
   readout.textContent=label+'  '+format(data[marker][0])+'      /      '+format(data[marker][1])
  }else{
   const text=data.length+' samples'
   if(readout.textContent!==text)readout.textContent=text
  }
 }
 const nearest=({offsetX,offsetY})=>{
  let best=Infinity,index
  samples.forEach(([x,y],i)=>{
   const d=(x-offsetX)**2+.02*(y-offsetY)**2
   if(d<best){best=d;index=i}
  })
  return index
 }
 canvas.onpointermove=e=>draw(nearest(e))
 canvas.onclick=e=>onSeek?.(nearest(e))
 canvas.onpointerleave=()=>draw()
 new ResizeObserver(()=>draw()).observe(canvas)
 const setup=(points,xLabel,seek)=>{
  cursor=undefined;onSeek=seek
  label=xLabel
  data=points
  cachedWidth=undefined
  samples=[]
  lo=min=Infinity;hi=max=-Infinity
  for(const [x,y] of points){
   lo=Math.min(y,lo);hi=Math.max(y,hi);min=Math.min(x,min);max=Math.max(x,max)
  }
  if(hi===lo){const a=Math.max(1e-8,.1*Math.abs(hi));lo-=a;hi+=a}
  if(min===max){min-=.5;max+=.5}
  draw()
 }
 setup.mark=i=>{cursor=i;draw()}
 return setup
}
