// Draw from the solved samples at the output resolution. The low-opacity
// reference path stays visible while the marker follows the actual load order.
function gfemResponseChart({title,field,unit,axis,x,ys,names,frame,lo,hi}){
 const min=Math.min(...x),max=Math.max(...x)
 const fmt=v=>String(+v.toPrecision(4))
 function get(i=frame){
  return {time:axis+'  '+fmt(x[i])+'   /   '+ys.map(y=>fmt(y[i])).join(' · ')+' '+unit}
 }
 function chart(g,w,h,index,palette,light){
  const size=Math.min(w,h),fs=size*.032
  const l=.13*w+fs*3.8,r=.86*w,t=.16*h+fs*1.8,b=.84*h-fs*2.6
  const px=v=>l+(v-min)/(max-min||1)*(r-l),py=v=>b-(v-lo)/(hi-lo||1)*(b-t)
  const ink=light?'#19344a':'#e6f2fe'
  const colors=light?[palette[1],palette[4]]:[palette[2],palette[4]]
  g.save()
  g.lineJoin=g.lineCap='round'
  g.font='500 '+fs+'px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif'
  g.textBaseline='middle'
  function label(text,x,y,align='center',width=r-l){
   g.fillStyle=ink;g.textAlign=align;g.fillText(text,x,y,width)
  }
  function line(x1,y1,x2,y2,alpha){
   g.globalAlpha=alpha;g.lineWidth=fs*.055;g.strokeStyle=ink
   g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();g.globalAlpha=1
  }
  const ticks=w<h?4:6
  for(let k=0;k<=ticks;k++){
   const v=min+(max-min)*k/ticks,p=px(v)
   line(p,t,p,b,.15)
   label(fmt(v),p,b+fs,'center',(r-l)/ticks*.92)
  }
  for(let k=0;k<=4;k++){
   const v=lo+(hi-lo)*k/4,p=py(v)
   line(l,p,r,p,.18)
   label(fmt(v),l-.46*fs,p,'right',3.25*fs)
  }
  if(lo<=0&&hi>=0)line(l,py(0),r,py(0),.4)
  line(px(x[index]),t,px(x[index]),b,.65)
  label(axis,(l+r)/2,b+fs*2.45)
  label(field+' · '+unit,l,t-fs*1.45,'left',names?(r-l)*.29:r-l)
  ys.forEach((y,j)=>{
   const color=colors[j]
   g.strokeStyle=g.fillStyle=color
   g.lineWidth=fs*.15
   g.setLineDash(j?[fs*.34,fs*.26]:[])
   if(names){
    const start=l+(r-l)*(.33+.35*j)
    g.beginPath();g.moveTo(start,t-fs*1.45);g.lineTo(start+fs*1.1,t-fs*1.45);g.stroke()
    label(names[j],start+fs*1.42,t-fs*1.45,'left',(r-l)*.31-fs*1.42)
   }
   function trace(end,alpha){
    g.globalAlpha=alpha
    g.beginPath()
    for(let k=0;k<=end;k++)g.lineTo(px(x[k]),py(y[k]))
    g.stroke()
   }
   trace(x.length-1,.24)
   trace(index,1)
   g.setLineDash([])
   g.fillStyle=color;g.strokeStyle=ink;g.lineWidth=fs*.075
   g.beginPath();g.arc(px(x[index]),py(y[index]),fs*.245,0,2*Math.PI);g.fill();g.stroke()
  })
  g.restore()
 }
 return {title,field,unit,lo,hi,frames:x.length,frame,factor:0,closed:false,note:'',get,chart}
}
