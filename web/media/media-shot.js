;(()=>{
const palettes={
 Lagoon:['#23327a','#086da6','#06bec6','#acedd5','#ffbc46','#ff4126'],
 Ember:['#251937','#76245a','#c43145','#fc7332','#ffb637','#fff5b5'],
 Iris:['#422076','#643ed7','#358bff','#04cfce','#ade569','#ffdf60'],
 Diverging:['#143996','#3689cc','#a6d7ec','#f9d6a5','#e96a37','#ab182b']
}
const format=x=>String(+x.toPrecision(4))
const ease=x=>x*x*(3-2*x)
const mix=(a,b,x)=>a+(b-a)*x
function pose(s,src,t){
 const cycle=.5-.5*Math.cos(Math.PI*2*t)
 const p={...s.a,t,load:s.influence?s.loadFactor/100*(s.rampLoad?cycle:1):1,index:src.frames>1?Math.round(t*(src.frames-1)):0,
  shape:s.shape/100*(s.pulse?cycle:1),reveal:s.reveal?cycle:1,
  cutting:s.section!==0,cut:s.section===2?mix(1.02,s.cut/100,cycle):s.cut/100}
 if(s.camera===1){
  p.yaw+=26*Math.sin(Math.PI*2*t)
  p.zoom*=1-.085*(1-cycle)
  p.pitch+=9*(1-cycle)
 }else if(s.camera===2)p.yaw+=360*t
 else if(s.camera===3){
  for(const k of Object.keys(s.a)){
   let delta=s.b[k]-s.a[k]
   if(k==='yaw'||k==='roll')delta-=360*Math.round(delta/360)
   p[k]=s.a[k]+delta*ease(t)
  }
 }
 return p
}
function caption(g,w,h,src,s,p,data,field){
 if(!s.labels||s.debug>=3)return
 const em=Math.min(w,h)/53,margin=em*2.6
 const light=s.stage===1
 const white=light?'#122a3d':'#edf6fa',muted=light?'#294359':'#b5cbdc'
 const text=(content,x,y,scale,color,bold=false,align='left',max=w-2*margin)=>{
  g.textAlign=align;g.textBaseline='alphabetic'
  g.fillStyle=color;g.font=(bold?'600 ':'400 ')+em*scale+'px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif'
  if(s.stage===3||s.stage===4){g.shadowColor='#061523';g.shadowBlur=em*.36;g.lineWidth=.14*em;g.strokeStyle='#0c1b2cad';g.strokeText(content,x,y,max)}
  g.fillText(content,x,y,max)
  g.shadowBlur=0
 }
 g.save()
 const special=s.debug===1?'Surface normals':src.field
 text(s.title||src.title,margin,margin+em,1.35,white,true)
 text(special+(s.debug!==1&&src.unit?'   /   '+src.unit:''),margin,margin+2.6*em,1,muted)
 const art=!s.debug&&(s.liquid||s.effect!=='Shaded')
 const show=!art&&field&&s.debug!==1&&(s.blend>0||s.debug===2)
 if(show){
  const width=Math.min(15*em,w*.35),bar=g.createLinearGradient(margin,0,margin+width,0)
  palettes[s.palette].forEach((c,i)=>bar.addColorStop(i/5,c))
  g.fillStyle=src.hi===src.lo?palettes[s.palette][0]:bar
  g.fillRect(margin,h-margin-1.6*em,width,.28*em)
  text(s.influence?'0':format(src.lo),margin,h-margin,.92,white)
  if(src.hi!==src.lo)text(format(s.influence?2*src.hi:src.hi),margin+width,h-margin,.92,white,false,'right')
 }
 if(art)text(s.liquid?'Illustrative liquid surface':'Artistic color   /   '+s.effect,margin,h-margin,.93,muted)
 const time=s.influence?'Load '+format(p.load*100)+'%   ·   peak '+format(src.hi*p.load)+' '+src.unit:data.time|| (src.frames>1?'Frame '+(p.index+1)+' / '+src.frames:'')
 const motion=src.factor?'Shape ×'+format(src.factor*p.shape):''
 const status=[src.history?'Density extrusion':'',motion,p.cutting?'Section':'',s.reveal?'Field reveal':''].filter(Boolean).join('    /    ')
 const max=w*.48
 text(status,w-margin,h-margin-(time?em*1.48:0),.93,muted,false,'right',max)
 text(time,w-margin,h-margin,1,white,true,'right',max)
 g.restore()
}
globalThis.GFEMShot={pose,palettes,format,caption}
})()
