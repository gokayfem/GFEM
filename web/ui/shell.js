const isPart=()=>!!(p.link||p.shaft||p.flange)
const spanLength=()=>p.shaft?.length??p.flange?.length??(41+(p.eye?.spacing??79))
const fieldId=()=>({stress:2,def:1,contact:3}[tab]||0)
const bearingId=()=>p.loads[sel]?.type==='bearing'?sel:p.loads.findIndex(l=>l.type==='bearing')
const boreSide=()=>p.bc==='pin'?1-p.base:p.loads[bearingId()]?.side
const part=()=>p.shaft?'Stepped shaft':p.flange?'Hub flange':p.link?'Connecting link':p.arch?'Arched bar':'Straight bar'
const levels=()=>isPart()?[4,8,12]:[4,8,12,24,48,96]
const prop=(k,v)=>'<div class=prop><span>'+k+'</span><span>'+v+'</span></div>'
const titles={contact:'Bore pressure',geo:'Geometry',mat:'Materials',mesh:'Mesh',force:'Loads',bc:'Support',stress:'Equivalent stress',def:'Total deformation',study:'Static structural',results:'Solution'}
const collapsed=new Set()
let probeHit=null,interaction='rotate',dock='',showedFault=false
function syncGeometry(){
 label.splice(0,6,...(p.shaft?['Root','Tip','Bore','Journals','Shoulders','Barrel']:p.flange?['Bolt holes','Hub end','Bore','Back','Front','Outer wall']:p.link?['Large bore','Small bore','Outer −Y','Outer +Y','Bottom','Top']:['Root','Tip','Front','Rear','Bottom','Top']))
 $('arch').value=p.flange?4:p.shaft?3:p.link?2:+p.arch
 $('n').innerHTML=levels().map((n,i)=>'<option value='+n+'>'+(p.flange?[352,600,896][i]:p.shaft?[256,768,1536][i]:p.link?[320,768,1344][i]:4*n)+' elements</option>').join('')
 $('n').value=p.n
}
function tree(){
 const good=state&&!state.blocked
 const names={pin:'Clamp',bushing:p.link?'Bushing':'Elastic mount',clamp:'Fixed support',free:'Free body',slide:'Axial restraint',roller:'X restraint',stroke:'Prescribed motion',custom:'Custom restraint'}
 const loadIcon=k=>k==='total'?'force':k==='bearing'?'pressure':k
 const branch=['root','project',part(),[
  ['geo','geo','Geometry'],['mat','mat',p.tip?'Materials (2)':'Material'],['mesh','mesh',p.hexI?'Mesh · Hex8I':'Mesh · Hex8'],
  ['study','study','Static structural',[
   ['bc','bc',names[p.bc]+(['free','custom'].includes(p.bc)?'':' · '+label[p.base])],
   ...(p.bc==='pin'?[['pin','remote','Driven pin · '+label[1-p.base]]]:[]),
   ...p.loads.map((l,i)=>['load'+i,loadIcon(l.type),kinds[l.type]+' · '+label[l.side]]),
   ...(p.weight?[['gravity','gravity','Gravity']]:[]),...(p.temp?[['temp','temp','Temperature change']]:[]),
   ...(!p.loads.length&&p.bc!=='pin'?[['force','plus','Surface loads']]:[]),
   ['results','results','Solution',[
    ['def','def',titles.def],['stress','stress',titles.stress],...(boreSide()!=null?[['contact','pressure','Bore pressure']]:[]),['balance','reactions','Force balance']
   ]]
  ]]
 ]]
 let key=tab==='force'&&p.loads.length?'load'+sel:tab
 const filter=$('findTree').value.toLowerCase().trim()
 function build([id,pic,name,children],level,matched){
  const hit=matched||name.toLowerCase().includes(filter),opened=filter||!collapsed.has(id)
  const sub=opened&&children?children.map(x=>build(x,level+1,hit)).join(''):''
  if(!hit&&!sub)return ''
  return '<button data-key="'+id+'" class="leaf '+(id===key?'selected':'')+'" style="--level:'+level+'" '+(!good&&['def','stress','contact'].includes(id)?'disabled':'')+'><span class=arrow>'+(children?opened?'▾':'▸':'')+'</span>'+icon(pic,17)+'<span>'+name+'</span>'+(good&&['results','stress','def','balance'].includes(id)?'<span class=tick>✓</span>':'')+'</button>'+sub
 }
 $('tree').innerHTML=build(branch,0,false)||'<small>No matching items</small>'
 $('expandTree').textContent=collapsed.size?'+':'−'
}
$('tree').onclick=e=>{
 let key=e.target.closest('[data-key]')?.dataset.key
 if(!key)return
 if(['root','study','results'].includes(key)&&(e.target.classList.contains('arrow')||key==='root')){
  if(collapsed.has(key))collapsed.delete(key);else collapsed.add(key)
  tree();return
 }
 if(key==='pin'){focusPane('bc');$('pin_dx').focus();return}
 if(key==='balance'){showDock('ledger');return}
 if(key.startsWith('load')){sel=+key.slice(4);key='force'}
 if(['gravity','temp'].includes(key)){focusPane('force');$(key==='gravity'?'weight':'temp').focus();return}
 focusPane(key)
}
$('findTree').oninput=tree
$('expandTree').onclick=()=>{if(collapsed.size)collapsed.clear();else ['study','results'].forEach(v=>collapsed.add(v));tree()}
function context(){
 const mod=document.querySelector('#pages .on')
 $('titleContext').textContent=(mod.dataset.page==='lab'?part()+'   /   ':'')+mod.textContent
}
// A signed corner check. For a trilinear map the three oriented edge
// tangents at each corner are proportional to the Jacobian columns there.
function meshMetrics(m){
 let min=Infinity,cell=0,short=Infinity,long=0
 m.H.forEach((h,e)=>h.forEach((node,i)=>{
  const tangents=[1,2,4].map(b=>{
   const d=sub(m.X[h[i|b]],m.X[h[i&~b]]),len=norm(d)
   short=Math.min(short,len);long=Math.max(long,len)
   return mul(d,1/len)
  })
  const det=dot(tangents[0],cross(tangents[1],tangents[2]))
  if(det<min){min=det;cell=e+1}
 }))
 return {short,long,min,cell}
}
all('[data-page]').forEach(b=>b.addEventListener('click',context))
function syncShell(){
 titles.stress=$('stressOutput').value==='vm'?'Equivalent stress':$('stressOutput').selectedOptions[0].text
 $('field').options[2].text=titles.stress
 candidate=-1;cancelAnimationFrame(hoverFrame);$('sceneCaption').hidden=true
 const solved=!!state&&!state.blocked,result=['def','stress','contact'].includes(tab)
 $('resultBox').hidden=!result||!solved
 $('recoveryRow').hidden=tab!=='stress'
 $('modelBox').hidden=!['mesh','geo','study','results'].includes(tab)
 $('editor').hidden=!['mat','bc','force'].includes(tab)
 $('stats').hidden=tab!=='results'&&tab!=='study'
 $('detailsTitle').textContent='Details  ·  '+titles[tab]
 $('stressRow').hidden=tab!=='stress'
 $('scope').innerHTML=prop('Scope',tab==='contact'?label[boreSide()]:'All bodies')+(tab==='stress'?'':prop('Quantity',tab==='contact'?'Pressure (MPa)':'Magnitude (mm)'))
 $('counts').textContent=state?state.m.X.length.toLocaleString('en-US')+' nodes   ·   '+state.m.H.length.toLocaleString('en-US')+' elements':''
 $('measure').innerHTML=state?prop('Element',(p.hexI?'Hex8I':'Hex8')+'  ·  2 × 2 × 2')+prop('Nodes',state.m.X.length)+prop('Span',fmt(spanLength())+' mm')+prop('Materials',p.tip?2:1)+'<small>'+(isPart()?'Faceted part. Changing resolution resamples the geometry.':'Axial refinement. The cross section remains 2 × 2.')+'</small>':''
 $('field').disabled=!solved
 if(state&&tab==='mesh'){
  const q=state.quality??=meshMetrics(state.m)
  $('measure').innerHTML+='<div class=captionRow>Mesh quality</div>'+prop('Shortest edge',fmt(q.short)+' mm')+prop('Longest edge',fmt(q.long)+' mm')+prop('Min. scaled Jacobian',fmt(q.min))+prop('Element ID',q.cell)+'<small>Jacobian sampled at the eight corners. This metric alone cannot establish element validity or solution accuracy.</small>'
 }
 syncParts(solved)
 $('assignment')?.remove()
 if(state&&tab==='force'&&p.loads[sel]){
  const a=state.applied[sel],face=state.m.Q.filter(q=>q.side===p.loads[sel].side)
  $('editor').insertAdjacentHTML('beforeend','<div id="assignment"><div class=captionRow>Selected region</div>'+prop('Area',fmt(a.area)+' mm²')+prop('Surface faces',face.length)+prop('Nodes',new Set(face.flatMap(q=>q.nodes)).size)+'</div>')
 }
 all('[data-tab=stress],[data-tab=def],#probe,#v_probe,#v_extrema').forEach(el=>el.disabled=!solved)
 $('image').disabled=!state
 $('plus').disabled=p.loads.length>=8
 const type=$('status').className
 $('progress').className=type
 $('progress').textContent=!solved?'⚠  Solve blocked':type?'⚠  Solved with warnings':'✓  Solved'
 $('summaryLine').textContent=solved&&!type?'Residual   '+state.res.toExponential(1)+' N    ·    Convergence unchecked':$('status').textContent
 $('summaryLine').title=$('status').textContent
 if(type){showDock('status');showedFault=true}
 else if(showedFault){if(dock==='status')showDock('');showedFault=false}
 if(!solved&&interaction==='probe')interaction='rotate'
 context();tree()
}
function focusPane(name){
 if(['stress','def','contact'].includes(name)&&(!state||state.blocked))return
 tab=name
 $('field').value=fieldId()
 if(!+$('field').value&&interaction==='probe')interaction='rotate'
 collapsed.clear()
 $('detailsBody').scrollTop=0;panel();syncShell();paint()
 const leaf=document.querySelector('.leaf.selected')
 if(leaf){let box=$('tree'),dy=leaf.getBoundingClientRect().bottom-box.getBoundingClientRect().bottom
 if(dy>0)box.scrollTop+=dy
 if(dy<leaf.offsetHeight-box.clientHeight)box.scrollTop+=dy+box.clientHeight-leaf.offsetHeight}
}
all('[data-tab]').forEach(el=>el.onclick=()=>focusPane(el.dataset.tab))
$('field').onchange=()=>focusPane(['study','def','stress','contact'][+$('field').value])
$('stressOutput').onchange=()=>{syncShell();paint()}
$('arch').onchange=e=>update(()=>{
 const v=+e.target.value
 p=preset([1,0,7,9,10][v]);sel=0;showDock('')
 resetView()
})
$('example').onchange=e=>{
 const k=+e.target.value
 update(()=>{
  p=preset(k);sel=0;tab=k>=6?'stress':k>=3?'bc':'force'
  collapsed.clear();$('findTree').value='';$('detailsBody').scrollTop=0;showDock('');resetView()
 })
 $('example').value=k
}
$('plus').onclick=()=>{focusPane('force');$('add').click();$('val').select()}
$('solve').onclick=()=>{refresh();if(state&&!state.blocked)focusPane(tab==='def'?'def':'stress')}
function resetProbe(){
 probeHit=null;$('probed').textContent='Click an element in a result view to inspect the original samples.'
 if(dock==='refinement')showDock('')
}
function showDock(id){
 if(id==='bore')boreMap(state,p,sel,$('bore'))
 dock=id;$('deck').hidden=!id
 for(const child of $('deck').children)child.hidden=child.id!==id
 all('[data-dock]').forEach(b=>b.classList.toggle('active',b.dataset.dock===id))
}
$('reactions').onclick=()=>showDock('ledger')
$('progress').onclick=()=>showDock(dock==='status'?'':'status')
all('[data-dock]').forEach(b=>b.onclick=()=>{
 const id=b.dataset.dock
 if(id===dock){showDock('');if(id==='probed'){interaction='rotate';resetProbe();paint()}return}
 if(id==='refinement'&&!$('refinement').textContent){if($('refine').disabled)showDock('status');else $('refine').click();return}
 if(id==='probed'){if(!$('probe').disabled)$('probe').click();else showDock('status');return}
 showDock(id)
})
$('help').onclick=()=>GFEMPages.open($('about'),'About GFEM')
function separator(id,horiz){
 const handle=$(id),root=$('workspace'),prop=horiz?'--pane':'--tree'
 const owner=horiz?root.closest('main'):root
 const coord=e=>horiz?e.clientX:e.clientY
 const now=()=>horiz?$('outline').offsetWidth:$('tree').offsetHeight
 const set=value=>owner.style.setProperty(prop,Math.round(Math.max(horiz?295:65,Math.min(value,horiz?Math.min(root.offsetWidth*.6,root.offsetWidth-366):root.offsetHeight-175)))+'px')
 handle.onpointerdown=e=>{
  const offset=now()-coord(e)
  handle.setPointerCapture(e.pointerId)
  handle.onpointermove=e=>{if(handle.hasPointerCapture(e.pointerId))set(offset+coord(e))}
 }
 handle.ondblclick=()=>owner.style.removeProperty(prop)
 handle.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();set(now()+(['ArrowLeft','ArrowUp'].includes(e.key)?-12:12))}}
}
separator('hsplit',true);separator('vsplit',false)
document.addEventListener('keydown',e=>{
 if($('lab').hidden||document.querySelector('dialog[open]')||e.altKey)return
 const k=e.key.toLowerCase(),edit=e.target.matches('input,select')
 const id=(e.ctrlKey||e.metaKey)?k==='s'?'save':!edit&&k==='z'?'undo':null:!edit?({f:'v_fit',i:'v_iso',m:'v_mesh'})[k]:null
 if(id){e.preventDefault();if(edit)e.target.blur();$(id).click()}
})
