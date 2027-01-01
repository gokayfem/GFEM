// Keep keyboard focus in place when a panel rebuilds its controls.
;(()=>{
'use strict'
const selector='button,input:not([type=hidden]),select,textarea,summary,a[href],[tabindex]'
const usable=el=>!!el&&el.isConnected&&!el.matches(':disabled')&&!el.closest('[inert],[hidden]')&&el.getClientRects().length>0
const controls=root=>[...root.querySelectorAll(selector)]
const tabbable=root=>controls(root).filter(el=>el.tabIndex>=0&&usable(el))
const lost=()=>!document.activeElement||document.activeElement===document.body
// A change event fired by leaving a field runs after focus has left it.
let leaving=null,depth=0
document.addEventListener('keydown',e=>{
 if(e.key!=='Tab'&&e.key!=='Enter')return
 const from=e.target
 if(!from.matches?.('input,select,textarea'))return
 const state=leaving={from,step:e.key==='Tab'?(e.shiftKey?-1:1):0}
 setTimeout(()=>{if(leaving===state)leaving=null})
},true)
document.addEventListener('pointerdown',()=>{leaving=null},true)

function identity(el){
 if(el.id)return '#'+el.id
 const data=el.dataset.key??el.dataset.item??el.dataset.catalog
 if(data!=null)return el.tagName+'@'+data
 const branch=el.parentElement?.querySelector(':scope>[data-item]')
 if(branch)return el.className+'@'+branch.dataset.item
 const label=el.getAttribute('aria-label')||(el.matches('button,summary,a')?el.textContent.trim():el.closest('label')?.firstElementChild?.textContent||el.closest('label')?.textContent.trim()||el.name||el.title)
 return el.tagName+':'+(el.type||'')+':'+label
}
const memory=new WeakMap()
function describe(root,el){
 const list=controls(root),name=identity(el)
 return {root,name,nth:list.filter(q=>identity(q)===name).indexOf(el),index:list.indexOf(el)}
}
function locate({root,name,nth}){
 return controls(root).filter(q=>identity(q)===name)[nth]
}
function nearby({root,index}){
 const list=controls(root)
 for(let d=0;d<list.length;d++)for(const el of [list[index+d],list[index-d]])if(usable(el))return el
}
function beyond(root,step){
 const all=tabbable(root.closest('main')||document.body).filter(el=>!root.contains(el))
 const side=step>0?Node.DOCUMENT_POSITION_FOLLOWING:Node.DOCUMENT_POSITION_PRECEDING
 const rest=all.filter(el=>root.compareDocumentPosition(el)&side)
 return step>0?rest[0]:rest.at(-1)
}
function keep(roots,rebuild,fallback){
 if(depth)return rebuild()
 roots=[].concat(roots).filter(Boolean)
 const moving=leaving&&roots.some(r=>r.contains(leaving.from))&&(lost()||document.activeElement===leaving.from)?leaving:null
 const el=moving?.from||document.activeElement
 const root=el&&roots.find(r=>r.contains(el)&&r!==el)
 if(!root)return rebuild()
 const origin=describe(root,el),step=moving?.step||0
 let goal=origin
 if(step){
  const order=tabbable(root),next=order[order.indexOf(el)+step]
  goal=next?describe(root,next):null
 }
 const top=root.scrollTop
 depth++
 try{return rebuild()}finally{
  depth--
  if(el.isConnected?false:lost()){
   if(moving)leaving=null
   if(!root.scrollTop&&top)root.scrollTop=top
   let target=goal?locate(goal):beyond(root,step)
   if(!usable(target))target=(goal&&nearby(goal))||(usable(fallback)?fallback:null)
   target?.focus({preventScroll:!step})
  }
 }
}
// Remember a control that opens an editor, so focus can return after a rebuild.
function remember(root){
 const el=document.activeElement
 if(el&&root.contains(el))memory.set(el,describe(root,el))
}
function find(el){
 const origin=el&&memory.get(el)
 if(!origin)return null
 const target=locate(origin)
 return usable(target)?target:null
}
globalThis.GFEMFocus={keep,remember,find}
})()
