// Retain the study-owned controls so file handling, validation, shortcuts and
// assistant actions follow the same code paths as a direct click.
;(()=>{
 const get=id=>document.getElementById(id)
 function group(bar,title,...items){
  const block=document.createElement('div')
  block.className='cmd-group'
  block.setAttribute('role','group')
  block.setAttribute('aria-label',title)
  const caption=document.createElement('span')
  caption.textContent=title
  block.append(caption,...items.map(item=>typeof item==='string'?get(item):item))
  bar.append(block)
 }
 function action(text,symbol,run){
  const button=document.createElement('button')
  button.type='button'
  button.textContent=text
  button.dataset.symbol=symbol
  button.onclick=run
  return button
 }
 function runAtEnd(bar,...ids){
  for(const id of ids)bar.append(get(id))
  get(ids.at(-1)).classList.add('primary')
 }
 const el=get('elbar')
 group(el,'Case','elopen','elsave')
 const materialButton=document.createElement('button')
 materialButton.type='button'
 materialButton.dataset.catalog='elements'
 materialButton.dataset.symbol='mat'
 materialButton.textContent='Material library…'
 group(el,'Properties',materialButton)
 group(el,'Mesh','elremesh','elskin','elcheck')
 group(el,'Export','elresults','elmeshOut','elproject')
 runAtEnd(el,'elcancel','elsolve')
 const fluids=document.querySelector('#fluids .sp-bar')
 group(fluids,'Case','flOpen','flSave')
 const fluidMaterial=document.querySelector('[data-catalog="fluids"]')
 fluidMaterial.dataset.symbol='mat'
 group(fluids,'Properties',fluidMaterial)
 group(fluids,'Simulation','flReset','flStep','flPause')
 group(fluids,'Export','flCSV','flVTU')
 runAtEnd(fluids,'flRun')
 const surface=document.querySelector('#remesh .sp-bar')
 group(surface,'Geometry','rmopen','rmshell')
 group(surface,'Export','rmsave')
 runAtEnd(surface,'rmcancel','rmrun')
 const print=document.querySelector('#printing .sp-bar')
 group(print,'Source','prUse','prOpen')
 group(print,'Prepare','prRepair','prUndo','prAuto')
 group(print,'Export','prSTL')
 runAtEnd(print,'prStop','pr3MF')
 const mesh=document.querySelector('#import .sTools')
 group(mesh,'Mesh','miOpen')
 group(mesh,'Export','miVTU','miNative')
 runAtEnd(mesh,'miSolve')
 mesh.closest('section').querySelector('.sSettings>.actions:empty')?.remove()
 // Keep the hidden file picker in the document.
 mesh.querySelector('.options').hidden=true
 for(const id of ['motion','coupon','heat','points','cycle']){
  const study=get(id),bar=study.querySelector('.sTools')
  const material=study.querySelector('[data-catalog]')
  if(material){
   const oldRow=material.closest('.actions')
   material.dataset.symbol='mat'
   group(bar,'Material',material,id==='heat'?'htReset':'ptReset')
   if(oldRow&&!oldRow.childElementCount)oldRow.remove()
  }
  if(id==='cycle'){
   group(bar,'Loading',action('Reset inputs','reset',()=>{
    const inputs=study.querySelectorAll('.panel input')
    for(const field of inputs)field.value=field.defaultValue
    inputs[0].dispatchEvent(new Event('input',{bubbles:true}))
   }))
  }
  const slider=get(({motion:'motTime',coupon:'cpTime',heat:'htTime',points:'ptCursor'})[id])
  if(slider){
   const jump=end=>()=>{
    if(slider.disabled)return
    slider.value=end?slider.max:slider.min
    slider.dispatchEvent(new Event('input',{bubbles:true}))
   }
   const first=action('Start','start',jump(false)),last=action('End','end',jump(true))
   if(id==='points')group(bar,'Curve marker',first,last)
   else{
    const play=get(slider.id.replace('Time','Play'))
    const sync=()=>{first.disabled=last.disabled=play.disabled}
    new MutationObserver(sync).observe(play,{attributes:true,attributeFilter:['disabled']})
    sync()
    group(bar,'Playback',first,play,last)
   }
  }
  if(['heat','cycle','points'].includes(id)){
   const canvas=study.querySelector('canvas.primaryView')
   group(bar,'Export',action('Save plot','image',()=>{
    canvas.toBlob(blob=>{
     if(!blob)return
     const link=document.createElement('a')
     link.download='GFEM-'+id+'.png'
     link.href=URL.createObjectURL(blob)
     link.click()
     setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    })
   }))
  }
  if(id==='coupon'){
   get('cpSolve').setAttribute('form','cpForm')
   runAtEnd(bar,'cpSolve')
  }
  if(id==='motion')runAtEnd(bar,'motSolve')
 }
})()
