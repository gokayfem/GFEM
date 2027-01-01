;(()=>{
 const main=document.querySelector('main')
 const pages=document.getElementById('pages')
 const host=document.createElement('section')
 host.id='gfemSubpages'
 host.hidden=true
 host.innerHTML='<div class="subTrail"><button type="button" id="gfemBack"></button><span aria-label="Path"></span></div>'
 pages.after(host)
 const back=host.querySelector('button'),trail=host.querySelector('span'),stack=[]
 const current=()=>stack.at(-1)
 function render(){
  main.hidden=!!stack.length
  host.hidden=!stack.length
  if(!stack.length)return
  const names=[pages.querySelector('.on').textContent.trim(),...stack.map(p=>p.title)]
  back.textContent='← Back to '+names.at(-2)
  trail.textContent=names.join('  /  ')
  for(const item of stack)item.view.hidden=item!==current()
  host.style.height=Math.max(200,window.innerHeight-pages.getBoundingClientRect().bottom-window.scrollY)+'px'
 }
 function open(view,title){
  if(view.open)return
  stack.push({view,title,focus:document.activeElement,scroll:window.scrollY})
  host.append(view)
  window.scrollTo(0,0)
  render()
  view.show()
  view.scrollTop=0
  const focus=view.querySelector('[autofocus]')||view.querySelector('input:not([type=hidden])')||view.querySelector('button')||back
  focus.focus({preventScroll:true})
 }
 function close(view){
  if(view!==current()?.view)return
  const last=stack.pop()
  view.close()
  view.hidden=false
  render()
  if(!stack.length)window.dispatchEvent(new Event('resize'))
  window.scrollTo(0,last.scroll)
  if(last.focus?.isConnected)last.focus.focus({preventScroll:true})
 }
 function leave(){
  const view=current()?.view
  if(view&&view.dispatchEvent(new Event('cancel',{cancelable:true})))close(view)
 }
 back.onclick=leave
 host.addEventListener('submit',e=>{
  if(e.target.method==='dialog'){
   e.preventDefault()
   close(e.target.closest('dialog'))
  }
 })
 document.addEventListener('keydown',e=>{
  if(stack.length&&e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing){
   e.preventDefault()
   leave()
  }
 })
 // Module navigation replaces the entire path. Preserve parent state on Back.
 document.addEventListener('click',e=>{
  if(!stack.length)return
  const button=e.target.closest('#pages button,#titlebar button')
  if(!button||button.id==='gfemAssistant')return
  while(stack.length)close(current().view)
  button.focus({preventScroll:true})
 },true)
 window.addEventListener('resize',()=>{if(stack.length)render()})
 globalThis.GFEMPages={open,close}
})()
