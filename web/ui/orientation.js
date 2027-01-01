// The viewer uses a right, up, eye basis with Z up and -Y facing front.
// Keep controls outside both canvases so exports and picking stay independent.
function makeOrientationCube(view,align){
 const quarter=Math.PI/2
 const presets=[
  ['+X',-quarter,0],['−X',quarter,0],['+Y',Math.PI,0],['−Y',0,0],
  ['+Z',0,quarter],['−Z',0,-quarter],['Iso',Math.PI/4,Math.asin(1/Math.sqrt(3))]
 ]
 // Compare both camera axes so looking down Z with a different roll still
 // leaves the canonical +Z view selectable.
 const bases=presets.map(([,az,el])=>[
  [Math.cos(az),-Math.sin(az),0],
  [Math.sin(az)*Math.sin(el),Math.cos(az)*Math.sin(el),Math.cos(el)]
 ])
 const host=document.createElement('div')
 host.className='orientationCube'
 const root=host.attachShadow({mode:'open'})
 root.innerHTML=`<style>
  :host{position:absolute;right:10px;top:8px;display:grid;justify-items:center;pointer-events:none;user-select:none}
  svg{width:96px;height:96px;filter:drop-shadow(0 2px 2px #31415522)}
  polygon{pointer-events:fill;cursor:pointer;stroke:#526b80;stroke-width:1.2;stroke-linejoin:round}
  polygon:hover{fill:#94cff9;stroke:#125c92}
  text{fill:#1d3345;text-anchor:middle;dominant-baseline:central;font:650 13px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif}
  select{pointer-events:auto;cursor:pointer;background:#ffffffed;color:#213a4d;border:1px solid #9aafbf;
   border-radius:4px;font:600 12px "Source Sans 3 Variable", "Segoe UI", Arial, sans-serif;width:68px;height:26px;padding:0 5px}
  select:focus-visible{outline:2px solid #1263a3;outline-offset:1px}
  :host([data-size=small]) svg{width:76px;height:76px}
  :host([data-size=menu]) svg{display:none}
 </style>
 <svg viewBox="-48 -48 96 96" aria-hidden="true"></svg>
 <select aria-label="View orientation" title="Look from an axis or switch to isometric">
  <option disabled value="">View</option>
 </select>`
 view.append(host)
 const svg=root.querySelector('svg'),menu=root.querySelector('select')
 const point=(x,y)=>[x,y].join(',')
 const faces=[]
 function choose(index){
  const [,azimuth,elevation]=presets[index]
  align(azimuth,elevation)
 }
 presets.forEach(([name],index)=>{
  menu.add(new Option(name,index))
  if(index===6)return
  const make=tag=>document.createElementNS(svg.namespaceURI,tag)
  const group=make('g'),polygon=make('polygon'),label=make('text'),title=make('title')
  title.textContent='Look from '+name
  polygon.append(title)
  polygon.dataset.axis=name
  polygon.setAttribute('fill',['#bfd2e4','#e6eff7','#ffffff'][index>>1])
  polygon.onclick=()=>choose(index)
  label.textContent=name
  group.append(polygon,label)
  svg.append(group)
  faces.push({group,polygon,label})
 })
 menu.onchange=()=>choose(+menu.value)
 let size,previous
 return ({a,b,c,w,h})=>{
  const next=w<420||h<235?'menu':w<540||h<350?'small':'large'
  if(size!==next)size=host.dataset.size=next
  if(previous&&a.every((v,i)=>v===previous.a[i]&&b[i]===previous.b[i]))return
  previous={a,b}
  const near=(p,q)=>p.every((v,i)=>Math.abs(v-q[i])<1e-6)
  const index=bases.findIndex(([right,up])=>near(a,right)&&near(b,up))
  const selected=index<0?'':String(index)
  faces.forEach(({group,polygon,label},index)=>{
   const axis=index>>1,sign=index%2?-1:1,depth=sign*c[axis]
   group.style.display=depth>1e-7?'':'none'
   if(depth<=1e-7)return
   const i=(axis+1)%3,j=(axis+2)%3,x=sign*a[axis],y=-sign*b[axis]
   const corners=[[1,1],[1,-1],[-1,-1],[-1,1]]
   polygon.setAttribute('points',corners.map(([u,v])=>point(26*(x+u*a[i]+v*a[j]),26*(y-u*b[i]-v*b[j]))).join(' '))
   // Keep labels upright even after an inverted orbit. Omit edge-on labels.
   label.style.display=depth>.33?'':'none'
   label.setAttribute('x',26*x)
   label.setAttribute('y',26*y)
   label.style.fontSize=Math.min(14,depth*26)+'px'
  })
  if(menu.value!==selected)menu.value=selected
 }
}
