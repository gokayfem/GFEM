// Face means on the reference surface. Use the same pressure scale at every step.
function makeContactView(el,probe){
 const make=(tag,text)=>{const e=document.createElement(tag);e.textContent=text??'';return e}
 const toggle=make('button','Contact map'),dock=make('div'),bar=make('div')
 const group=make('select'),label=make('strong','Mean pressure'),readout=make('span'),canvas=make('canvas')
 toggle.hidden=dock.hidden=true
 dock.id='elcontactmap'
 toggle.setAttribute('aria-controls',dock.id)
 toggle.setAttribute('aria-expanded','false')
 el('tools').insertBefore(toggle,el('mag'))
 el('view').after(dock)
 dock.style.cssText='flex:0 1 174px;min-height:132px;display:flex;flex-direction:column;background:#f7fafe;border-top:1px solid #a9bfd4;font-size:12px'
 bar.style.cssText='display:flex;align-items:center;gap:10px;padding:5px 12px;white-space:nowrap'
 group.setAttribute('aria-label','Contact map region')
 group.style.cssText='max-width:37%;padding:2px 4px'
 readout.style.cssText='margin-left:auto;overflow:hidden;text-overflow:ellipsis;color:#214e73;font-variant-numeric:tabular-nums'
 canvas.setAttribute('aria-label','Mean contact pressure by face in MPa')
 canvas.style.cssText='flex:1;min-height:0;height:0;width:100%'
 bar.append(group,label,readout);dock.append(bar,canvas)
 const g=canvas.getContext('2d')
 const palette=['#192cc0','#076aff','#00bef5','#00dcca','#48d33f','#cde52c','#ffd52b','#ff7623','#dd251c']
 const key=ns=>ns.slice().sort((a,b)=>a-b).join(',')
 const dot=(u,v)=>u.reduce((s,x,i)=>s+x*v[i],0)
 const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
 const unit=u=>u.map(x=>x/Math.hypot(...u))
 const fmt=x=>Math.abs(x)<1e-10?'0':String(+x.toPrecision(4))
 let model,top,frames,peak=0,values,selected,hover,open=false,patches=[],pin
 function layout(){
  hover=null
  const o=model.obstacles[group.selectedIndex]
  pin=o.kind==='pin'
  const n=unit(pin?o.axis:o.normal)
  const ref=Math.abs(n[2])<.9?[0,0,1]:[0,1,0]
  // A +Y pin has angle atan2(x,z). A +Z plane uses global X and Y.
  const u=unit(pin?cross(n,ref):cross(ref,n)),v=pin?cross(u,n):cross(n,u)
  function uv(i){
   const p=model.nodes[i].map((x,d)=>x-o.origin[d])
   return pin?[Math.atan2(dot(p,u),dot(p,v))*180/Math.PI,dot(p,n)]:[dot(p,u),dot(p,v)]
  }
  const angles=[]
  patches=model.groups[o.group].map(face=>{
   const {inds,nc,e}=top.bounds.get(key(face)),points=[]
   for(let j=0;j<nc;j++){
    points.push(uv(inds[j]))
    if(inds.length>=2*nc)points.push(uv(inds[nc+j]))
   }
   if(pin)for(const p of points)angles.push(p[0])
   return {id:e.id,inds,key:key(inds),points}
  })
  if(pin){
   // Put the cut in the widest empty angular sector. For a full cylinder
   // duplicate and clip faces crossing the cut instead of drawing a chord.
   angles.sort((a,b)=>a-b)
   let gap=angles[0]+360-angles.at(-1),start=angles[0]
   for(let i=1;i<angles.length;i++)if(angles[i]-angles[i-1]>gap){
    gap=angles[i]-angles[i-1];start=angles[i]
   }
   let end=start
   for(const {points} of patches){
    for(const p of points)if(p[0]<start)p[0]+=360
    if(Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0]))>180){
     for(const p of points)if(p[0]<start+180)p[0]+=360
    }
    for(const p of points)end=Math.max(end,p[0])
   }
   if(end>start+360){
    for(const {points} of patches){
     const shift=360*Math.round(points[0][0]/360)
     for(const p of points)p[0]-=shift
    }
   }
  }
  draw()
 }
 function draw(){
  if(dock.hidden)return
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1
  if(!w||!h)return
  if(canvas.width!==Math.round(w*dpr))canvas.width=Math.round(w*dpr)
  if(canvas.height!==Math.round(h*dpr))canvas.height=Math.round(h*dpr)
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h)
  label.hidden=w<475
  const L=67,R=w-(w<450?77:104),T=9,B=h-30
  if(R<=L||B<=T)return
  let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity
  for(const {points} of patches)for(const [x,y] of points){
   a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y)
  }
  const wrap=pin&&b-a>=360-1e-8
  if(wrap){a=-180;b=180}
  if(a===b){a-=.5;b+=.5}
  if(c===d){c-=.5;d+=.5}
  const X=x=>L+(x-a)/(b-a)*(R-L),Y=y=>B-(y-c)/(d-c)*(B-T)
  const text=(s,x,y,align='center')=>{
   g.fillStyle='#36516a';g.font='11px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif';g.textAlign=align;g.fillText(s,x,y)
  }
  g.fillStyle='#e3ebf3';g.fillRect(L,T,R-L,B-T)
  g.save();g.beginPath();g.rect(L,T,R-L,B-T);g.clip()
  for(const p of patches){
   const path=p.path=new Path2D()
   for(const shift of wrap?[-360,0,360]:[0]){
    p.points.forEach(([x,y],i)=>i?path.lineTo(X(x+shift),Y(y)):path.moveTo(X(x+shift),Y(y)))
    path.closePath()
   }
   const level=peak?Math.max(0,Math.min(8,(values.get(p.key)||0)*8/peak)):0
   const i=Math.min(7,Math.floor(level))
   g.fillStyle='rgb('+[1,3,5].map(k=>{
    const channel=j=>parseInt(palette[j].slice(k,k+2),16)
    return Math.round(channel(i)+(channel(i+1)-channel(i))*(level-i))
   }).join(',')+')'
   g.fill(path);g.lineWidth=.8;g.strokeStyle='#ffffff99';g.stroke(path)
  }
  for(const p of patches)if(p.id===selected||p===hover){
   g.strokeStyle='#132839';g.lineWidth=4;g.stroke(p.path)
   g.strokeStyle=p===hover?'white':'#ffe163';g.lineWidth=2;g.stroke(p.path)
  }
  g.restore()
  text(fmt(d),L-6,T+4,'right');text(fmt(c),L-6,B+3,'right')
  g.save();g.translate(14,(B+T)/2);g.rotate(-Math.PI/2);text(pin?'Axial (mm)':'v (mm)',0,0);g.restore()
  const ticks=Math.max(1,Math.min(6,Math.floor((R-L)/76)))
  for(let i=0;i<=ticks;i++){
   const x=a+(b-a)*i/ticks
   text(fmt(x),X(x),B+13)
  }
  text(pin?'Angle (°)':'u (mm)',(L+R)/2,B+26)
  const grad=g.createLinearGradient(0,B,0,T)
  palette.forEach((color,i)=>grad.addColorStop(i/8,color))
  const x=R+18
  g.fillStyle=peak?grad:palette[0];g.fillRect(x,T,10,B-T)
  text(fmt(peak),x+15,T+5,'left');text('MPa',x+15,(T+B)/2+4,'left');text('0',x+15,B+2,'left')
  readout.textContent=hover?'Element '+(hover.id+1)+' · '+fmt(values.get(hover.key)||0)+' MPa':'Pick a face to inspect'
  canvas.style.cursor=hover?'pointer':'default'
 }
 function hit(e){
  const x=e.offsetX,y=e.offsetY
  if(x<67||x>canvas.clientWidth-(canvas.clientWidth<450?77:104)||y<9||y>canvas.clientHeight-30)return
  g.save();g.resetTransform()
  const p=patches.find(p=>p.path&&g.isPointInPath(p.path,x,y))
  g.restore();return p
 }
 canvas.onpointermove=e=>{const p=hit(e);if(p!==hover){hover=p;draw()}}
 canvas.onpointerleave=()=>{hover=null;draw()}
 canvas.onclick=e=>{const p=hit(e);if(p)probe(p.id,p.inds)}
 group.onchange=layout
 toggle.onclick=()=>{
  open=!open;dock.hidden=!open
  toggle.classList.toggle('active',open);toggle.setAttribute('aria-expanded',String(open))
  if(open)layout()
 }
 new ResizeObserver(draw).observe(canvas)
 return function update(m,t,result,picked){
  const history=result?.steps?.frames,frame=result?.frameContact??history?.at(-1)?.contact
  toggle.hidden=m?.contact?.method!=='hard'||!frame?.faceMean?.length
  dock.hidden=toggle.hidden||!open
  if(toggle.hidden)return
  const changed=t!==top||m!==model||frames!==history
  model=m;top=t;selected=picked
  if(changed){
   frames=history;peak=0
   for(const f of frames||[])for(const q of f.contact?.faceMean||[])peak=Math.max(peak,q.value)
   group.replaceChildren(...m.obstacles.map(o=>new Option(o.group,o.group)))
  }
  values=new Map(frame.faceMean.map(q=>[key(q.face),q.value]))
  if(!dock.hidden)changed?layout():draw()
 }
}
