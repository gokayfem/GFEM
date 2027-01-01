// Shared by Project and Elements. Style changes never edit case data.
function dockViewOptions(el,button,p){
 p.hidden=true;p.className='viewOptions'
 const parent=el('panel')||el('body')||el('fit')
 parent.before(p)
 button.setAttribute('aria-controls',p.id)
 if(typeof commandIcon==='function')button.insertAdjacentHTML('afterbegin',commandIcon(button.id.endsWith('Peel')?'mesh':'stress',16))
 function toggle(open){
  p.hidden=!open;button.setAttribute('aria-expanded',String(open))
  if(open){
   const setup=el('dialog')
   if(setup?.open)setup.prepend(p)
   else parent.before(p)
   for(const sibling of document.querySelectorAll('.viewOptions:not([hidden])'))
    if(sibling!==p)sibling.closeDock()
   p.scrollTop=0
   if(innerWidth<=800)p.scrollIntoView({block:'nearest'})
  }else parent.before(p)
 }
 p.closeDock=()=>toggle(false)
 button.onclick=()=>toggle(p.hidden)
 button.setAttribute('aria-expanded','false')
 p.querySelector('button').onclick=()=>{p.closeDock();button.focus()}
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!p.hidden&&p.getClientRects().length){e.preventDefault();p.closeDock();button.focus()}
 })
 document.addEventListener('click',e=>{
  if(!p.hidden&&e.target.closest('#pages,#pjtabs,#pjtasks,#pjCommands,#elbar,[data-model]'))p.closeDock()
 },true)
}
function fieldOptions(el,rebuild,draw){
 const prefix=el('fit').id.slice(0,-3)+'Render'
 const b=document.createElement('button')
 b.id=prefix;b.textContent='Display';b.title='Field colors, lighting, resolution and PNG export'
 b.type='button';el('reset').after(b)
 const p=document.createElement('div')
 p.id=prefix+'Panel'
 p.setAttribute('role','group');p.setAttribute('aria-label','Field display')
 p.innerHTML=`<header><strong>Field display</strong><button type="button">Close</button></header>
 <label>Quality <select><option value="native">Native</option><option value="fine">Fine · supersampled</option><option value="fast">Fast</option></select></label>
 <label>Palette <select><option value="auto">Automatic</option><option value="sequential">Sequential</option><option value="signed">Diverging · zero centered</option><option value="classic">Classic spectrum</option></select></label>
 <label>Light field surfaces <input type="checkbox" checked></label>
 <label>Isolines · nodal fields <input type="checkbox"></label>
 <label>Feature edges when Mesh is off <input type="checkbox" checked></label>
 <p style="margin:8px 0;color:#435d75">Disable lighting, isolines, Mesh and feature edges to compare face colors with the legend. Cell peaks stay discontinuous.</p>
 <footer><output></output><button type="button">Save PNG</button></footer>`
 dockViewOptions(el,b,p)
 const [quality,palette]=p.querySelectorAll('select'),[light,contours,features]=p.querySelectorAll('input')
 const [close,save]=p.querySelectorAll('button'),output=p.querySelector('output')
 quality.onchange=palette.onchange=rebuild
 light.onchange=features.onchange=contours.onchange=draw
 let available
 function report(ok,w,h){
  available=ok
  const msg=(ok?'WebGL 2':'Software preview')+' · '+w+' × '+h
  if(output.textContent!==msg)output.textContent=msg
  if(light.disabled===ok)light.disabled=features.disabled=contours.disabled=!ok
 }
 save.onclick=()=>{
  // Read the fresh WebGL back buffer before the browser discards it.
  draw()
  const gpu=el('gpu'),ink=el('ink'),canvas=document.createElement('canvas')
  canvas.width=gpu.width;canvas.height=gpu.height
  const g=canvas.getContext('2d'),bg=g.createLinearGradient(0,0,0,canvas.height)
  const project=el('fit').id==='pjfit'
  bg.addColorStop(0,'#dae4ed');bg.addColorStop(1,'#fcfdfe')
  g.fillStyle=bg;g.fillRect(0,0,canvas.width,canvas.height)
  if(available)g.drawImage(gpu,0,0)
  g.drawImage(ink,0,0,canvas.width,canvas.height)
  canvas.toBlob(data=>{
   if(!data){output.textContent='PNG export failed';return}
   const a=document.createElement('a')
   a.href=URL.createObjectURL(data);a.download='GFEM-field.png';a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),15000)
  })
 }
 return {quality,palette,light,contours,features,report}
}
