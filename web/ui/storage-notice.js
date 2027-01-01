// Non-blocking notices for autosave, recovery and drafts.
;(()=>{
'use strict'
const style=document.createElement('style')
style.textContent=`
main .storeNotice{display:flex;flex:none;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:4px 12px;
 background:#e7f2fb;border-bottom:1px solid #b9d2e6;color:#1d3f5c;font:13px/1.35 var(--font-ui)}
main .storeNotice[hidden]{display:none!important}
main .storeNotice>span{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}
main .storeNotice.storeError{background:#fbe9e6;border-color:#e0a79d;color:#7d2416;box-shadow:inset 4px 0 #b3372f}
main section .storeNotice button{flex:none;width:auto;height:auto;min-height:26px;padding:2px 10px;white-space:nowrap;
 background:white;border:1px solid #a9bfd1;border-radius:3px;color:#204561;font:600 12.5px/1.3 var(--font-ui);cursor:pointer}
main section .storeNotice.storeError button{border-color:#d09a90;color:#7d2416}
main section .storeNotice button:hover{background:#f3f7fb}
main .resultRail>.storeNotice{flex:0 1 auto;flex-wrap:nowrap;min-width:0;max-width:70%;padding:0;background:none;border:0;box-shadow:none;color:#384f62}
main .resultRail>.storeNotice>span{flex:0 1 auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
main .resultRail>.storeNotice.storeError>span{color:#a2351c;font-weight:600}
main .resultRail:has(>.storeNotice:not([hidden]))>.resultSummary{display:none}
main .resultRail>.storeNotice:not([hidden]){margin-right:auto;padding-left:9px;max-width:calc(100% - 100px)}
main.wideView #project>.storeNotice:not(.storeError){display:none}
@media(max-width:760px){main .resultRail>.storeNotice:not(.storeError)>span{display:none}main section .resultRail>.storeNotice button{padding-inline:6px}}
`
document.head.append(style)
function notice(id,mount,inline=false){
 const box=document.createElement('div')
 box.id=id;box.className='storeNotice';box.hidden=true
 let shown=''
 function hide(){
  const focused=box.contains(document.activeElement)
  box.hidden=true;box.replaceChildren();shown=''
  return focused
 }
 // actions: [label, handler, id, title]
 function show(text,actions=[],error=false){
  const signature=JSON.stringify([text,error,actions.map(a=>[a[0],a[3]])])
  box.actions=actions
  if(signature===shown)return
  shown=signature
  const focused=box.contains(document.activeElement)?document.activeElement.id:''
  if(!box.isConnected)mount(box)
  box.classList.toggle('storeError',error)
  box.setAttribute('role',error?'alert':'group')
  if(error)box.removeAttribute('aria-label');else box.setAttribute('aria-label',inline?'Recovery':'Storage')
  const label=document.createElement('span')
  label.textContent=text;label.title=text
  box.replaceChildren(label,...actions.map(([name,,key,title],i)=>{
   const b=document.createElement('button')
   b.type='button';b.textContent=name
   if(key)b.id=key
   if(title||inline)b.title=title||text
   b.onclick=()=>box.actions[i][1]()
   return b
  }))
  box.hidden=false
  if(focused)document.getElementById(focused)?.focus({preventScroll:true})
 }
 return {box,show,hide}
}
const rail=scene=>box=>{
 const bar=document.getElementById(scene).querySelector('.resultRail')
 bar.insertBefore(box,bar.querySelector('.resultToggle'))
}
globalThis.GFEMNotice={notice,rail}
})()
