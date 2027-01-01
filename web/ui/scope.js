// Assignment overlay. The leader identifies the selected region, never a
// remote application point. A separate, fixed-size glyph shows direction.
function paintScope(g,scope,project,a,b,c,w,h,cut){
 if(!scope?.nodes?.size)return
 const small=w<540||h<325
 const legend=small?136:162
 const cube=w>=350&&h>=235
 const points=[]
 // Depth increases toward the viewer. Prefer a near-side node close to
 // the projected selection center, excluding peeled and off-screen nodes.
 const stride=Math.ceil(scope.nodes.size/2000)
 let n=0,xmin=w,xmax=0,ymin=h,ymax=0,zmin=Infinity,zmax=-Infinity
 for(const id of scope.nodes){
  if(cut&&!cut.nodes.has(id))continue
  const p=project(id)
  if(!p)continue
  const [x,y,z]=p
  if(x<3||x>w-3||y<3||y>h-3||!Number.isFinite(x+y+z))continue
  if(n++%stride)continue
  points.push(p)
  xmin=Math.min(xmin,x);xmax=Math.max(xmax,x)
  ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)
  zmin=Math.min(zmin,z);zmax=Math.max(zmax,z)
 }
 if(!points.length)return
 const reserved=(x,y)=>x>w-112&&y>h-110||x<legend&&y<130||cube&&x>w-112&&y<132||y>h-42
 let anchor,best=Infinity
 for(const p of points){
  const [x,y,z]=p
  const distance=Math.hypot(x-(xmin+xmax)/2,y-(ymin+ymax)/2)
  const score=distance+(w+h)*((reserved(x,y)?3:0)+(zmax-z)/(zmax-zmin||1))
  if(score<best){anchor=p;best=score}
 }
 const [x,y]=anchor
 g.save()
 g.lineJoin='round'
 g.lineCap='round'
 g.setLineDash([])
 const ink='#203e59',gold='#ffe163'
 function marker(px,py,r){
  g.beginPath();g.arc(px,py,r,0,Math.PI*2)
  g.fillStyle=gold;g.fill()
  g.strokeStyle=ink;g.lineWidth=1.25;g.stroke()
 }
 const q=scope.load
 // Pressure follows face normals. A spatial multiplier can reverse a
 // traction. Nodal entries 4–6 and remote moments are not forces.
 let direction
 if(q&&!q.linear&&['force','traction','nodal','remote'].includes(q.kind)&&q.vector){
  const [i=0,j=0,k=0]=q.vector
  const length=Math.hypot(i,j,k)
  if(length>0&&Number.isFinite(length)){
   const component=v=>(i*v[0]+j*v[1]+k*v[2])/length
   direction=[component(a),-component(b),component(c)]
  }
 }
 const title=scope.name||'Selection'
 const subtitle=q?.kind==='traction'?'Traction direction only':'Force direction only'
 const font='600 12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif'
 g.font=font
 const inset=direction?38:10,height=direction?42:25
 const limit=h<172+height?w-legend-112:w-16
 const width=Math.min(238,limit,Math.max(direction?120:58,Math.ceil(g.measureText(title).width))+inset+10)
 const clamp=(v,l,r)=>Math.max(l,Math.min(r,v))
 let box
 best=Infinity
 // Keep the label out of the legend, camera controls, scale and triad.
 for(const dx of [30,-width-30,-width/2,legend-x,w-112-width-x]){
  const l=clamp(x+dx,8,w-width-8)
  const right=l+width>w-112
  const top=Math.max(8,l<legend?130:0,right&&cube?132:0)
  const bottom=h-(right?110:42)-height
  if(bottom<top||width<inset+40)continue
  for(const dy of [-height-22,22,-height/2,top-y,bottom-y]){
   const t=clamp(y+dy,top,bottom)
   const tx=clamp(x,l,l+width),ty=clamp(y,t,t+height)
   const d=Math.hypot(tx-x,ty-y)
   const score=Math.abs(d-38)
   if(d>9&&score<best){best=score;box={l,t,tx,ty}}
  }
 }
 if(scope.nodal||!scope.size){
  const radius=points.length>350?2.2:3.2
  for(const p of points)if(p!==anchor)marker(p[0],p[1],radius)
 }
 if(box){
  const {l,t,tx,ty}=box
  g.beginPath();g.moveTo(x,y);g.lineTo(tx,ty)
  g.strokeStyle='white';g.lineWidth=3.5;g.stroke()
  g.strokeStyle=ink;g.lineWidth=1.4;g.stroke()
  marker(x,y,4)
  g.beginPath();g.roundRect(l,t,width,height,4)
  g.fillStyle='#fffffffa';g.fill()
  g.strokeStyle='#738da5';g.lineWidth=1;g.stroke()
  g.fillStyle='#dba819';g.fillRect(l+1,t+4,3,height-8)
  g.fillStyle=ink;g.textAlign='left';g.textBaseline='alphabetic'
  const available=width-inset-9
  let label=title
  if(g.measureText(label).width>available){
   let lo=0,hi=label.length
   while(hi-lo>1){
    const mid=Math.floor((lo+hi)/2)
    if(g.measureText(label.slice(0,mid)+'…').width<=available)lo=mid
    else hi=mid
   }
   label=label.slice(0,lo)+'…'
  }
  g.fillText(label,l+inset,t+17)
  if(direction){
   g.font='11px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif'
   g.fillStyle='#49637a'
   g.fillText(available<100?'Direction only':subtitle,l+inset,t+33,available)
   const [dx,dy,dz]=direction
   g.translate(l+21,t+21)
   g.fillStyle=g.strokeStyle='#bc402b';g.lineWidth=2
   if(Math.hypot(dx,dy)<.025){
    // End-on view: a dot points toward the viewer, a cross away.
    g.beginPath();g.arc(0,0,9,0,2*Math.PI);g.stroke()
    g.beginPath()
    if(dz>0){g.arc(0,0,3,0,2*Math.PI);g.fill()}
    else{g.moveTo(-4,-4);g.lineTo(4,4);g.moveTo(4,-4);g.lineTo(-4,4);g.stroke()}
   }else{
    g.rotate(Math.atan2(dy,dx))
    g.beginPath();g.moveTo(-11,0);g.lineTo(6,0);g.stroke()
    g.beginPath();g.moveTo(12,0);g.lineTo(3,4.5);g.lineTo(3,-4.5);g.closePath();g.fill()
   }
  }
 }else marker(x,y,4)
 g.restore()
}
