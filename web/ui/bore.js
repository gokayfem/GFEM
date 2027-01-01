// Lateral pressure on the link, cut at −X. Tiles contain one raw sample.
function boreMap(s,p,sel,host){
 host.replaceChildren()
 if(!s||!p.link)return
 const pin=p.bc==='pin'
 const i=p.loads[sel]?.type==='bearing'?sel:p.loads.findIndex(l=>l.type==='bearing')
 if(pin?!s.pressure:!s.applied[i]?.pressure)return
 const side=pin?1-p.base:p.loads[i].side
 const cx=24+side*(p.eye?.spacing??79),N=4*p.n
 const X=s.m.X,bore=s.ends[side]
 const top=Math.max(...bore.map(j=>X[j][2]))
 const rows=Array.from({length:pin?3:2},()=>Array(N))
 const load=pin?[0,0]:s.applied[i].F
 let peak
 function put([x,y,z],value){
  // Pin nodes lie at integer angular intervals. Face centroids are
  // halfway between. Indexing wraps around both representations of −X.
  const phase=pin?0:.5
  const theta=Math.atan2(y,x-cx)
  const col=Math.round((1+theta/Math.PI)*N/2-phase)%N
  const row=Math.round(1-z/top-phase)
  const sample={row,col,z,value,angle:(col+phase)*360/N-180,tiles:[]}
  rows[row][col]=sample
  if(!peak||value>peak.value)peak=sample
 }
 if(pin){
  for(const j of bore){
   put(X[j],s.pressure[j])
   load[0]+=s.R[j][0]
   load[1]+=s.R[j][1]
  }
 }else{
  for(const [face,value] of s.applied[i].pressure){
   put([0,1,2].map(k=>face.nodes.reduce((v,j)=>v+X[j][k],0)/4),value)
  }
 }
 const colors=['#192cc0','#076aff','#00bef5','#00dcca','#48d33f','#cde52c','#ffd52b','#ff7623','#dd251c']
 function color(v){
  if(!v)return ''
  const k=(colors.length-1)*v/peak.value,a=Math.floor(k)
  if(a===colors.length-1)return colors[a]
  const part=(i,j)=>parseInt(colors[i].slice(j,j+2),16)
  return 'rgb('+[1,3,5].map(j=>Math.round((1-k+a)*part(a,j)+(k-a)*part(a+1,j))).join(',')+')'
 }
 const num=x=>String(+x.toPrecision(5)).replace('-','−')
 const force=x=>Math.abs(x)<1e-10*Math.hypot(load[0],load[1])?'0':num(x)
 function item(parent,cls,text){
  const el=document.createElement('div')
  el.className=cls
  if(text!==undefined)el.textContent=text
  parent.append(el)
  return el
 }
 const frame=item(host,'boreMap')
 const head=item(frame,'bmLine')
 const source=pin?'Pin contact':'Bearing load '+(i+1)
 item(head,'bmName',source+' · '+(side?'Small':'Large')+' bore · '+(pin?'Nodes':'Faces'))
 const key=item(head,'bmKey')
 item(key,'bmZero')
 item(key,'','0')
 if(peak.value)item(key,'bmRamp').style.background='linear-gradient(to right,'+colors.join(',')+')'
 item(key,'','Peak '+num(peak.value)+' MPa')

 const grid=item(frame,'bmGrid')
 grid.tabIndex=0
 grid.setAttribute('role','group')
 grid.setAttribute('aria-label',source+' pressure. Use arrow keys to inspect samples.')
 item(grid,'bmAxis','Z (mm)')
 const ticks=item(grid,'bmAngles')
 for(const [idx,text] of ['−180°','−90° −Y','0° +X','90° +Y','180°'].entries())
  item(ticks,'',text).style.left=25*idx+'%'
 let current=null
 const foot=item(frame,'bmLine bmFoot')
 const out=item(foot,'bmRead')
 out.setAttribute('aria-live','polite')
 item(foot,'','Fx '+force(load[0])+' N   Fy '+force(load[1])+' N'
  +(pin?'   Max penetration '+num(s.penetration*1000)+' µm':''))
 function select(sample){
  if(current===sample)return
  if(current)for(const tile of current.tiles)tile.classList.remove('bmSelected')
  current=sample
  for(const tile of sample.tiles)tile.classList.add('bmSelected')
  out.textContent=num(sample.angle)+'°   Z '+num(sample.z)+' mm   '+num(sample.value)+' MPa'
 }
 rows.forEach((row,r)=>{
  item(grid,'bmAxis',num(row[0].z))
  const strip=item(grid,'bmStrip')
  strip.style.height=pin&&r!==1?'16px':'32px'
  // Half tiles at the left and right edges refer to the same periodic node.
  // Top and bottom nodal rows cover only half an axial interval.
  for(let j=0;j<N+Number(pin);j++){
   const sample=row[j%N],tile=item(strip,'bmTile')
   if(pin&&j%N===0)tile.style.flexGrow='.5'
   tile.style.backgroundColor=color(sample.value)
   tile.onpointerenter=tile.onpointerdown=()=>select(sample)
   sample.tiles.push(tile)
  }
 })
 grid.onkeydown=e=>{
  const delta={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key]
  if(!delta)return
  e.preventDefault()
  const r=Math.max(0,Math.min(rows.length-1,current.row+delta[0]))
  select(rows[r][(current.col+delta[1]+N)%N])
 }
 select(peak)
}
