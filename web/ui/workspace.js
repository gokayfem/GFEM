// Shared lower pane. Solver-owned controls keep their IDs, event handlers
// and state. Only the size and expansion state belong to the workbench.
;(()=>{
 const main=document.querySelector('main')
 const get=id=>document.getElementById(id)
 const make=(cls,tag='div')=>{
  const element=document.createElement(tag)
  element.className=cls
  return element
 }
 const key='gfem-results-height'
 let height=0,lastHeight=260
 try{height=Math.max(0,Math.min(1200,Number(localStorage.getItem(key))||0))}catch{}
 const panes=[]
 function size(px,save=true){
  height=Math.max(0,Math.round(px))
  if(height)lastHeight=height
  // Read the active pane once before writing layout during a drag.
  const visible=panes.find(({section})=>!section.hidden)
  const current=visible?Math.min(height,limit(visible.grip)):height
  main.style.setProperty('--results-height',height+'px')
  for(const {grip,more,body} of panes){
   body.hidden=!height
   grip.setAttribute('aria-valuenow',current)
   more.setAttribute('aria-expanded',String(!!height))
  }
  if(save){
   try{localStorage.setItem(key,String(height))}catch{}
   window.dispatchEvent(new Event('resize'))
  }
 }
 function limit(grip){
  const available=grip.parentElement.clientHeight
  return available?Math.max(0,Math.floor((available-86)*.55)):1200
 }
 function install(section){
  const id=section.id
  const scene=section.querySelector('#graphics,#pjscene,#elscene,.sp-main article,.stage')
  const view=scene.querySelector(':scope>#view,:scope>#pjview,:scope>#elview,:scope>.sp-view,:scope>canvas')
  const tools=scene.querySelector('#viewTools,.pjbar,#eltools,.sp-tools,.row')
  const grip=make('resultGrip'),rail=make('resultRail'),body=make('resultBody')
  const more=make('resultToggle','button'),guide=make('resultGuide')
  const settings=section.querySelector('#outline,#pjwork aside,#elsettings,.sp-main aside,.sSettings')
  settings.classList.add('inspector')
  if(section.classList.contains('spatial')){
   const sheet=make('propertySheet')
   sheet.append(...Array.from(settings.children).slice(1))
   settings.append(sheet)
  }
  scene.classList.add('studyScene')
  view.classList.add('primaryView')
  tools.classList.add('viewBar')
  body.id=id+'ResultsPane'
  more.type='button'
  more.setAttribute('aria-controls',body.id)
  more.textContent=({motion:'Tip history',coupon:'Stress–strain'})[id]||'Details'
  if(id==='lab')get('docks').addEventListener('click',()=>{
   if(!height&&!get('deck').hidden)size(Math.min(limit(grip),lastHeight))
  })
  if(id==='project')get('pjmessages').addEventListener('click',e=>{
   if(!height&&!get('pjlog').hidden){
    e.stopImmediatePropagation()
    size(Math.min(limit(grip),lastHeight))
    get('pjlog').querySelector('.pjlogscroll').focus({preventScroll:true})
   }
  },true)
  const summary=make('resultSummary')
  const take=(...items)=>summary.append(...items)
  const watch=[]
  const detail=(...items)=>{
   body.append(...items)
   watch.push(...items)
  }
  if(section.classList.contains('secondary')){
   const footer=make('studyFoot','footer')
   const units=make('studyUnits','span')
   units.textContent=({import:'mm · N · MPa',motion:'ms · N · µm',heat:'s · mm · °C',coupon:'mm · N · MPa',points:'Material point',cycle:'Strain % · Stress MPa'})[id]
   const status=({import:'miStatus',motion:'motStatus',coupon:'cpStatus',cycle:'cyResult',heat:'htSource'})[id]
   footer.append(status?get(status):'Material response',units)
   section.append(footer)
  }
  switch(id){
   case 'lab':
    take(get('docks'))
    detail(get('deck'))
    break
   case 'project':
    take(get('pjtimebar'))
    detail(get('pjlog'),get('pjhistory'))
    break
   case 'elements':
    detail(get('elprobe'),get('elcontactmap'),get('elhistory'),get('elmodebar'))
    break
   case 'printing':
    take(get('prRail'))
    break
   case 'fluids':
    take(get('flTime'))
    break
   case 'remesh':
    take(get('rmlegend'))
    break
   case 'import':
    take(get('miAssignments'),get('miLegend'))
    detail(get('miSummary'))
    break
   case 'motion':
    take(get('motTime').parentElement)
    get('motFail').classList.add('sceneWarning')
    body.append(...scene.querySelectorAll(':scope>.rbar,:scope>.row:not(.viewBar),:scope>svg'))
    break
   case 'coupon':
    take(get('cpTime').parentElement)
    body.append(...scene.querySelectorAll(':scope>.row:not(.viewBar),#cpChart'))
    break
   case 'heat':
    take(get('htTime').parentElement)
    get('htRange').classList.add('sceneWarning')
    break
   case 'points':
    take(get('ptCursor').parentElement)
    get('ptError').classList.add('sceneWarning')
    break
  }
  const hints={
   project:'Drag to orbit · Shift-drag to pan · Scroll to zoom',
   elements:'Click to probe · Drag to orbit · Scroll to zoom',
   remesh:'Drag to orbit · Shift-drag to pan · Scroll to zoom',
   cycle:'Strain path · 0 → +amplitude → −amplitude → +amplitude → 0'
  }
  if(hints[id]){
   const hint=make('viewHint','span')
   hint.textContent=hints[id]
   summary.append(hint)
  }
  if(!body.children.length||watch.length){
   for(const [,name,module,,text] of studyGuide){
    if(module!==id)continue
    const row=make('guideRow'),title=document.createElement('strong')
    title.textContent=name
    row.append(title,document.createTextNode(text))
    guide.append(row)
   }
   body.append(guide)
  }
  rail.append(summary,more)
  scene.append(grip,rail,body)
  grip.tabIndex=0
  grip.setAttribute('role','separator')
  grip.setAttribute('aria-label','Results height')
  grip.setAttribute('aria-controls',body.id)
  grip.setAttribute('aria-valuemin',0)
  grip.title='Drag or use arrow keys to resize results. Double-click to collapse.'
  panes.push({section,grip,more,body})
  const toggle=()=>size(height?0:Math.min(limit(grip),lastHeight))
  more.onclick=toggle
  grip.ondblclick=()=>size(0)
  grip.onkeydown=e=>{
   const actual=body.offsetHeight
   const next={ArrowUp:actual+12,ArrowDown:actual-12,Home:0,End:limit(grip)}[e.key]
   if(e.key==='Enter')toggle()
   else if(Number.isFinite(next))size(Math.min(limit(grip),next))
   else return
   e.preventDefault()
  }
  let start
  grip.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary)return
   start=e.clientY+body.getBoundingClientRect().height
   grip.setPointerCapture(e.pointerId)
  }
  grip.onpointermove=e=>{
   if(grip.hasPointerCapture(e.pointerId))size(Math.min(limit(grip),start-e.clientY),false)
  }
  grip.onlostpointercapture=()=>size(height<24?0:height)
  new ResizeObserver(()=>{
   if(!scene.clientHeight)return
   const max=limit(grip)
   grip.setAttribute('aria-valuemax',max)
   grip.setAttribute('aria-valuenow',Math.min(height,max))
  }).observe(scene)
  // A requested probe, solver message or new result must remain reachable.
  for(const item of watch)new MutationObserver(()=>{
   if(item.hidden||section.hidden||item.closest('main').hidden)return
   if(!height)size(Math.min(limit(grip),lastHeight))
   body.scrollTop=item.offsetTop
   if(item.id==='pjlog')item.querySelector('.pjlogscroll').focus({preventScroll:true})
  }).observe(item,{attributes:true,attributeFilter:['hidden']})
 }
 for(const section of main.querySelectorAll(':scope>section:not(#geometry)'))install(section)
 size(height,false)
})()
