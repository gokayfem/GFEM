;(()=>{
 const get=id=>document.getElementById(id)
 const trigger=get('gfemFind')
 const dialog=document.createElement('dialog')
 dialog.id='gfemCommands'
 dialog.setAttribute('aria-label','Find a command')
 dialog.innerHTML=`
 <div class="fcSearch">${icon('search',20)}
 <input autofocus type="text" role="combobox" aria-label="Find a command" aria-autocomplete="list" aria-expanded="true" aria-controls="fcList" autocomplete="off" spellcheck="false" placeholder="Find a command, module or project example">
 <button type="button" aria-label="Close command search">Esc</button></div>
 <div id="fcList" role="listbox" aria-label="Commands"></div>
 <div class="fcFooter"><span role="status"></span><span>↑ ↓ Navigate &nbsp; Enter Select</span></div>`
 document.body.append(dialog)
 const input=dialog.querySelector('input'),list=get('fcList'),status=dialog.querySelector('[role=status]')
 const modules={geometry:'mesh',lab:'study',project:'project',elements:'mesh',fluids:'pressure',remesh:'edges',printing:'mesh',import:'open',motion:'rotate',heat:'temp',coupon:'def',points:'mat',cycle:'reactions'}
 // Only expose explicitly selected controls. Never mirror general edit, reset or delete buttons.
 const actions={geometry:'#geoFit,#geoFront,#geoTop,#geoIso',
  lab:'#ribbon [data-tab],#solve,#refine,#probe,#reactions,#save,#vtk,#native,#image,#tools button',
  project:'#pjsave,#pjbuild,#pjrun,#pjdetails,#pjresults,#pjfit,#pjreset,#pjplay,#pjRender,#pjPeel,#pjfocus,#pjmessages,#pjfilterBtn,#pjeditLoads,#pjeditSupport',
  elements:'[data-model],#elsave,#elresults,#elmeshOut,#elcheck,#elsolve,#elfit,#elreset',
  fluids:'#flSave,#flCSV,#flVTU,#flStep,#flRun,#flPause,#flFit,#flViewReset',
  remesh:'#rmsave,#rmfit,#rmreset',
  printing:'#prOpen,#prUse,#prAuto,#prFit,#prReset,#prSTL,#pr3MF,#prRepair',
  import:'#miReset,#miSimple,#miAdvanced,#miSolve,#miVTU,#miNative',
  motion:'#motReset,#motPlay,#motSolve',heat:'#htPlay,#htTime,#htHot',coupon:'#cpSolve',
  points:'#ptModel,#ptCursor',cycle:'#cyE,#cyY,#cyH,#cyA'
 }
 const fields={cyE:'Young’s modulus',cyY:'Initial yield stress',cyH:'Hardening modulus',cyA:'Strain amplitude',htHot:'Hot end temperature',ptModel:'Material model',ptCursor:'Plot cursor'}
 const labels={
  help:'Controls and licenses',save:'Save case',refine:'Compare mesh resolutions',reactions:'Force balance',
  vtk:'Export results as VTU',native:'Export native input',image:'Export image as PNG',
  pjreset:'Reset view',elreset:'Reset view',rmreset:'Reset view',
  pjfit:'Zoom to fit',elfit:'Zoom to fit',flFit:'Zoom to fit',rmfit:'Zoom to fit'
 }
 const clean=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
 const available=b=>b.isConnected&&!b.matches(':disabled')&&!b.closest('[hidden],[inert]')&&b.getClientRects().length>0
 function commands(){
  const rows=[]
  function add(group,name,pic,run,keywords=''){
   rows.push({group,name,pic,run,title:clean(name),search:clean([name,group,keywords].join(' '))})
  }
  const active=document.querySelector('#pages .on'),page=active.dataset.page
  function control(b,group){
   if(!b||!available(b))return
   const focus=b.matches('input,select')
   const name=labels[b.id]||fields[b.id]||b.getAttribute('aria-label')||b.textContent.trim()||b.title
   if(!name)return
   const pic=b.dataset.tab||b.id.replace(/^v_/,'')
   const art=/fit/i.test(pic)?'fit':/save/i.test(pic)?'save':/solve|run/i.test(pic)?'solve':
    b.dataset.catalog?'mat':b.closest('#tools,#ribbon')?pic:group==='Help'?'info':modules[page]
   add(group,name,art,()=>{if(available(b))focus?b.focus():b.click()},b.title)
  }
  for(const b of get(page).querySelectorAll(actions[page]))control(b,active.textContent.trim())
  control(document.getElementById('mediaOpen'),'Media · render, video and topology')
  control(document.getElementById('examplesOpen'),'Examples · models, studies and shaders')
  control(document.getElementById('unitConvert'),'Unit converter')
  control(document.querySelector('[data-catalog=active]'),'Library')
  for(const b of document.querySelectorAll('#studyHelp,#help'))control(b,'Help')
  for(const b of document.querySelectorAll('#pages [data-page]')){
   add('Module',b.textContent.trim(),modules[b.dataset.page],()=>b.click(),b.dataset.page)
  }
  const examples=get('pjexample')
  for(const opt of (examples.closest('[inert]')?[]:examples.options)){
   if(opt.matches(':disabled'))continue
   add('Project example',opt.label,'project',()=>{
    get('examplesOpen').click()
    get('sgWorkspace').value='project'
    get('sgWorkspace').dispatchEvent(new Event('change'))
    get('sgModel').value=opt.value
    get('sgOpen').focus()
   },opt.value+' '+(opt.parentElement.label||''))
  }
  return rows
 }
 let rows=[],matches=[],index=-1
 function select(next){
  if(index>=0)list.children[index].setAttribute('aria-selected','false')
  index=next
  const row=list.children[index]
  status.textContent=matches[index].group==='Project example'?'Review in Examples, then add to Project':count()
  row.setAttribute('aria-selected','true')
  input.setAttribute('aria-activedescendant',row.id)
  row.scrollIntoView({block:'nearest'})
 }
 function count(){return matches.length===1?'1 command':matches.length+' commands'}
 function filter(){
  const query=clean(input.value),words=query.split(' ')
  const rank=r=>r.title===query?0:r.title.startsWith(query)?1:r.title.includes(query)?2:3
  matches=rows.filter(r=>words.every(w=>r.search.includes(w))).sort((a,b)=>rank(a)-rank(b))
  list.replaceChildren()
  index=-1
  input.removeAttribute('aria-activedescendant')
  status.textContent=count()
  if(!matches.length){list.textContent='No matches. Try another command or module.';return}
  matches.forEach((item,i)=>{
   const row=document.createElement('div')
   row.id='fcOption'+i
   row.setAttribute('role','option')
   row.setAttribute('aria-selected','false')
   row.innerHTML=icon(item.pic,17)+'<span></span><small></small>'
   row.querySelector('span').textContent=item.name
   row.querySelector('small').textContent=item.group
   row.onclick=()=>choose(i)
   list.append(row)
  })
  list.scrollTop=0
  select(0)
 }
 function choose(i){
  if(!matches[i])return
  GFEMPages.close(dialog)
  matches[i].run()
 }
 function open(){
  if(dialog.open){input.select();return}
  rows=commands()
  input.value=''
  GFEMPages.open(dialog,'Find command')
  filter()
  input.focus()
 }
 trigger.setAttribute('aria-controls',dialog.id)
 trigger.setAttribute('aria-keyshortcuts','Control+k Meta+k')
 trigger.addEventListener('click',open)
 dialog.querySelector('button').onclick=()=>GFEMPages.close(dialog)
 input.oninput=filter
 input.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Enter'){e.preventDefault();choose(index);return}
  const n=matches.length
  if(!n)return
  const step=Math.max(1,Math.floor(list.clientHeight/list.firstElementChild.offsetHeight)-1)
  const to={ArrowDown:(index+1)%n,ArrowUp:(index+n-1)%n,PageDown:Math.min(index+step,n-1),PageUp:Math.max(index-step,0)}[e.key]
  if(to!==undefined){e.preventDefault();select(to)}
 }
 document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'){
   e.preventDefault()
   if(!e.repeat){
    if(!dialog.open&&document.querySelector('#gfemSubpages dialog[open]'))trigger.click()
    else open()
   }
  }
 })
})()
