;(()=>{
const el=id=>document.getElementById(id)
const add=(target,name,size=16)=>target.insertAdjacentHTML('afterbegin',icon(name,size))
for(const [id,name]of Object.entries({pjfilterBtn:'search',pjnew:'project',pjundo:'undo',pjtake:'geo',pjdetails:'study',pjresults:'results',gfemFind:'search'}))add(el(id),name)
el('pjname').insertAdjacentHTML('beforebegin',icon('project',17))
function wire(id,path){
 el(id).innerHTML='<svg class="ico" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" d="'+path+'"/></svg>'
}
wire('pjfold','M5 2h9v10 M2 5h9v9H2ZM4 9.5h5')
const project=el('project'),main=project.closest('main')
const expanded=()=>main.classList.contains('wideView')
function expand(on){
 if(on&&el('pjdialog'))return
 main.classList.toggle('wideView',on)
 project.classList.toggle('expanded',on)
 for(const button of main.querySelectorAll('.expandView')){
  button.setAttribute('aria-pressed',String(on))
  button.title=on?'Restore layout (Esc)':'Expand graphics (Shift+F)'
  button.setAttribute('aria-label',on?'Restore layout':'Expand graphics')
  wire(button.id,on?'M1 5h4V1M15 5h-4V1M1 11h4v4M15 11h-4v4':'M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4')
 }
 window.dispatchEvent(new Event('resize'))
}
for(const bar of main.querySelectorAll('#viewTools,#pjscene>.pjbar:first-child,#eltools,.sp-tools,.gg-views,.stage>.row:first-of-type')){
 const b=bar.querySelector('#pjfocus')||document.createElement('button')
 if(!b.id){
  b.id=bar.closest('section').id+'Focus'
  b.type='button'
  bar.append(b)
 }
 b.classList.add('expandView')
 b.onclick=()=>expand(!expanded())
}
expand(false)
project.addEventListener('click',e=>{
 if(expanded()&&e.target.closest('#pjRender,#pjPeel,#pjCommands'))expand(false)
},true)
document.addEventListener('keydown',e=>{
 if(!main.getClientRects().length||e.defaultPrevented||el('pjdialog')||e.altKey)return
 const mod=e.ctrlKey||e.metaKey
 if(e.key==='Escape'&&expanded()&&!e.metaKey){expand(false);return}
 if(e.target.matches('input,textarea,select')||e.target.isContentEditable)return
 if(!mod&&e.shiftKey&&e.key.toLowerCase()==='f'){e.preventDefault();expand(!expanded());return}
 if(!project.getClientRects().length)return
 const key=e.key.toLowerCase()
 const id=mod?({s:'save',z:'undo',enter:'run'})[key]:e.shiftKey?null:({f:'fit',i:'reset',m:'wire'})[key]
 if(id){e.preventDefault();el('pj'+id).click()}
 else if(key==='escape'&&document.querySelector('#pjpanel #pjedit')&&!el('pjdetails').disabled)el('pjdetails').click()
})
// Make the rest of the module strip reachable without a wheel or gesture.
const pages=el('pages')
const scrollers=document.createElement('div')
scrollers.id='pageScroll';scrollers.hidden=true
pages.after(scrollers)
for(const [d,name] of [[-1,'Previous modules'],[1,'More modules']]){
 const b=document.createElement('button')
 b.setAttribute('aria-label',name);b.title=name;b.textContent=d<0?'‹':'›'
 b.onclick=()=>{
  const strip=pages.getBoundingClientRect()
  const tabs=Array.from(pages.children)
  // Keep a complete label at the leading edge of each new group.
  const next=d>0?tabs.find(t=>t.getBoundingClientRect().right>strip.right)
                :tabs.reverse().find(t=>t.getBoundingClientRect().left<strip.left)
  if(!next){pages.scrollLeft=d>0?pages.scrollWidth:0;return}
  const box=next.getBoundingClientRect()
  pages.scrollLeft+=d>0?Math.floor(box.left-strip.left):Math.ceil(box.right-strip.right)
 }
 scrollers.append(b)
}
function updateArrows(){
 scrollers.firstChild.disabled=pages.scrollLeft<1
 scrollers.lastChild.disabled=pages.scrollLeft+pages.clientWidth>=pages.scrollWidth-1
}
function updateStrip(){
 const available=pages.parentElement.clientWidth
 scrollers.hidden=pages.scrollWidth<=available
 pages.style.width=scrollers.hidden?'100%':'calc(100% - '+scrollers.offsetWidth+'px)'
 updateArrows()
}
// Reveal keyboard and command selections inside the strip only. Never move
// the target underneath a pointer, even when its label is partially visible.
function reveal(button){
 const box=button.getBoundingClientRect(),strip=pages.getBoundingClientRect()
 if(button===pages.firstElementChild)pages.scrollLeft=0
 else if(button===pages.lastElementChild)pages.scrollLeft=pages.scrollWidth
 else if(box.left<strip.left)pages.scrollLeft+=Math.floor(box.left-strip.left)
 else if(box.right>strip.right)pages.scrollLeft+=Math.ceil(box.right-strip.right)
}
pages.addEventListener('click',e=>{
 const button=e.target.closest('[data-page]')
 if(button&&e.detail===0)reveal(button)
})
pages.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
 const buttons=Array.from(pages.querySelectorAll('[data-page]'))
 const i=buttons.indexOf(e.target)
 if(i<0)return
 const last=buttons.length-1
 const next=({ArrowLeft:Math.max(0,i-1),ArrowRight:Math.min(last,i+1),Home:0,End:last})[e.key]
 if(!Number.isInteger(next))return
 e.preventDefault()
 buttons[next].focus({preventScroll:true})
 reveal(buttons[next])
})
window.addEventListener('resize',updateStrip)
pages.addEventListener('scroll',updateArrows)
document.fonts?.ready.then(updateStrip)
updateStrip()
})()
