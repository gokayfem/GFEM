function plot(){
 let c=$('curve'),ctx=c.getContext('2d'),[w,h,d]=size(c)
 ctx.scale(d,d)
 let [E,Y,H,a]=['cyE','cyY','cyH','cyA'].map(id=>$(id).valueAsNumber)
 const out=$('cyResult')
 if(!(E>=.001&&E<=1000&&Y>0&&Y<=5000&&H>=0&&H<=1000&&a>0&&a<=5)){
  if(globalThis.GFEMSources)GFEMSources.cycle=()=>null
  out.textContent='Use E between 0.001 and 1000, yield stress above 0 to 5000, H from 0 to 1000 and amplitude above 0 to 5%.';return
 }
 const [I,K]=[0,1].map(b=>cycle(E*1000,Y,H*1000,a/100,b))
 const top=Math.max(...[...I,...K].map(r=>Math.abs(r[1])))
 if(globalThis.GFEMSources)GFEMSources.cycle=()=>gfemResponseChart({
  title:'Cyclic hardening',field:'Stress',unit:'MPa',axis:'Strain · %',
  x:I.map(r=>100*r[0]),ys:[I,K].map(series=>series.map(r=>r[1])),
  names:['Isotropic','Kinematic'],frame:201,lo:-top,hi:top
 })
 let x=v=>w/2+v*(w/2-65),y=v=>h/2-v*(h/2-50)
 ctx.font='13px Consolas';ctx.textAlign='center';ctx.fillStyle='#243548'
 for(let i of [-1,-.5,0,.5,1]){
  ctx.strokeStyle=i?'#d6dfe6':'#91a5b9'
  ctx.beginPath();ctx.moveTo(x(i),y(-1));ctx.lineTo(x(i),y(1));ctx.moveTo(x(-1),y(i));ctx.lineTo(x(1),y(i));ctx.stroke()
  ctx.fillText(fmt(a*i),x(i),h-31);ctx.fillText(String(+(i*top).toPrecision(3)),32,y(i)+4)
 }
 ctx.fillText('Stress · MPa',76,27);ctx.fillText('Strain · %',w/2,h-10)
 for(let series of [I,K]){
  ctx.beginPath();ctx.strokeStyle=series===I?'#1265ad':'#ca5117';ctx.setLineDash(series===I?[]:[6,4]);ctx.lineWidth=2.4
  for(let [e,v] of series)ctx.lineTo(x(100*e/a),y(v/top))
  ctx.stroke()
 }
 out.textContent='At the first negative peak, isotropic gives '+fmt(I[201][1])+' MPa and kinematic gives '+fmt(K[201][1])+' MPa.'
}
all('#cycle input').forEach(el=>el.oninput=plot)
function resize(){if(!$('cycle').hidden)plot();paint()}
window.onresize=resize;refresh()

