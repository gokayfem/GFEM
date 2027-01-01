;(()=>{
 const commands={
  geoNew:'new',geoOpen:'open',geoSave:'save',geoUndo:'undo',geoRedo:'redo',
  geoReference:'image',geoCombine:'combine',geoFEA:'mesh',geoPrint:'print',
  geoChat:'chat',geoFit:'fit',geoSolo:'isolate',
  pjnew:'new',pjopen:'open',pjsave:'save',pjundo:'undo',pjbuild:'mesh',pjtake:'transfer',
  elopen:'open',elremesh:'mesh',elskin:'mat',elsave:'save',elresults:'table',elmeshOut:'export',elproject:'transfer',elcheck:'check',
  flOpen:'open',flSave:'save',flCSV:'table',flVTU:'export',flReset:'reset',flStep:'step',flPause:'pause',
  rmopen:'open',rmsave:'export',rmshell:'transfer',
  prUse:'geo',prOpen:'open',prRepair:'repair',prUndo:'undo',prAuto:'rotate',prSTL:'export',
  miVTU:'export',miNative:'native',htReset:'reset',miOpen:'open'
 }
 for(const button of document.querySelectorAll('main :is(.gg-tools,.gg-views,#pjCommands,#elbar,.sp-bar,.sTools,.viewBar) button')){
  const id=button.id
  if(button.closest('#lab'))continue
  if(['ptReset','htPlay','cpPlay','motPlay'].includes(id)){
   // Study code changes the label when playback or the active law changes.
   const update=()=>{
    if(button.querySelector('svg'))return
    const key=id==='ptReset'?'reset':button.textContent==='Pause'?'pause':'play'
    button.title=button.textContent
    button.insertAdjacentHTML('afterbegin',commandIcon(key,21))
   }
   update()
   new MutationObserver(update).observe(button,{childList:true})
   continue
  }
  const name=button.dataset.symbol||commands[id]||(/fit$/i.test(id)?'fit':/reset$/i.test(id)?'reset':null)
  if(!name){
   if(button.querySelector('.cmd-icon')&&!button.title)button.title=button.textContent.trim()
   continue
  }
  button.querySelector('svg.ico')?.remove()
  button.insertAdjacentHTML('afterbegin',commandIcon(name,button.closest('.gg-tools,.pjTools,.cmd-group')?21:16))
  if(!button.title)button.title=button.textContent.trim()
 }
})()

// Keep native scrolling and tab order. Arrows appear only when commands overflow.
;(()=>{
 for(const bar of document.querySelectorAll('main section:not(#lab) :is(.gg-tools,#pjCommands,.sp-bar,#elbar,.sTools,.gg-views,.viewBar)')){
  function arrow(direction){
   const button=document.createElement('button')
   button.type='button'
   button.className='cmd-scroll'
   button.textContent=direction<0?'‹':'›'
   button.title=direction<0?'Previous commands':'More commands'
   button.setAttribute('aria-label',button.title)
   button.onclick=()=>bar.scrollBy({left:direction*Math.max(80,bar.clientWidth-110)})
   return button
  }
  const prev=arrow(-1),next=arrow(1)
  function sync(){
   prev.disabled=bar.scrollLeft<=1
   next.disabled=bar.scrollLeft+bar.clientWidth>=bar.scrollWidth-1
  }
  function resize(){
   if(!bar.clientWidth)return
   const x=bar.scrollLeft
   prev.remove()
   next.remove()
   if(bar.scrollWidth>bar.clientWidth+1){
    bar.prepend(prev)
    bar.append(next)
    bar.scrollLeft=x
    sync()
   }
  }
  bar.addEventListener('scroll',sync,{passive:true})
  const observer=new ResizeObserver(resize)
  observer.observe(bar)
  for(const item of bar.children)observer.observe(item)
 }
})()
