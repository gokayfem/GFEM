;(()=>{
'use strict'
const q=id=>document.getElementById('mc'+id), modal=document.getElementById('materialCatalog')
const {kind,fields,axes,compact,searchable,check}=Cards
let personal=[],items=[],matches=[],picked,start=0
const storageKey='gfem-materials-1',limit=80
const number=v=>String(+v.toPrecision(12))
function node(parent,tag,text){
 const n=document.createElement(tag)
 if(text!==undefined)n.textContent=text
 parent.append(n)
 return n
}
function options(id,choices){
 q(id).replaceChildren(...choices.map(([k,n])=>new Option(n,k)))
}
function validate(input){
 if(!Array.isArray(input)||input.length>2500)throw Error('Expected an array with at most 2,500 cards.')
 return input.map(r=>{
  const {name,group='Imported',source,props,note,phase}=r
  const c={name,group,origin:'Personal',source,props,note,phase}
  // These fields were ignored before, so unrelated values must not block an import.
  for(const key of ['author','license'])if(typeof r[key]==='string'&&r[key].trim())c[key]=r[key]
  if(r.status==='provisional')Object.assign(c,{status:r.status,caution:r.caution})
  check(c)
  if(kind(c)==='Reference')throw Error(name+' lacks a complete elastic, directional or liquid property set.')
  return c
 })
}
let writable=true
try{
 personal=validate(JSON.parse(GFEMProject.storedValue(localStorage,storageKey)||'[]'))
}catch{
 writable=false
 q('Info').textContent='Could not load personal cards. Changes in this session must be exported.'
}
function init(){
 items=personal.concat(materialRecords).map(c=>({c,type:kind(c),text:searchable(c)}))
 const rank={Thermoelastic:0,Elastic:1,Orthotropic:2,Liquid:3,Reference:5,Behavior:6}
 // Keep source order within each property class and put DFT estimates after engineering data.
 const order=m=>m.c.origin===Cards.sources.crystals?4:rank[m.type]
 items.sort((a,b)=>order(a)-order(b))
 function filterOptions(id,label,values){
  options(id,[['',label],...[...new Set(values)].sort().map(x=>[x,x])])
 }
 filterOptions('Origin','All collections',items.map(m=>m.c.origin))
 filterOptions('Group','All groups',items.map(m=>m.c.group))
 filterOptions('Kind','All records',items.map(m=>m.type))
 q('Kind').add(new Option('All isotropic solids','solid'),1)
 q('Total').textContent=items.length.toLocaleString('en-US')+' records'
 q('Export').disabled=!personal.length
}
function filtered(){
 const terms=q('Find').value.trim().split(/\s+/).map(compact).filter(Boolean)
 const key=q('Kind').value,group=q('Group').value,origin=q('Origin').value
 matches=items.filter(m=>(!origin||m.c.origin===origin)&&(!group||m.c.group===group)&&
  (!key||m.type===key||key==='solid'&&['Thermoelastic','Elastic'].includes(m.type))&&terms.every(t=>m.text.includes(t)))
 page(0)
}
function page(i){
 start=i
 const rows=q('Rows'),list=matches.slice(i,i+limit)
 rows.replaceChildren()
 for(const m of list){
  const r=node(rows,'tr'),c=m.c
  node(r,'td',c.name);node(r,'td',c.origin);node(r,'td',m.type+(c.status?' · provisional':''))
  r.tabIndex=-1
  r.onclick=()=>choose(m.c,r)
  r.onkeydown=e=>{
   const n={ArrowDown:r.nextElementSibling,ArrowUp:r.previousElementSibling,Home:rows.firstChild,End:rows.lastChild}[e.key]
   if(n){e.preventDefault();n.click();n.focus()}
  }
 }
 q('Count').textContent=list.length?(i+1)+'–'+(i+list.length)+' of '+matches.length:'No matching records'
 q('List').scrollTop=0
 q('Prev').disabled=i===0
 q('Next').disabled=i+limit>=matches.length
 choose(list[0]?.c,rows.firstChild)
}
function selectTarget(){return catalogTargets[q('Target').value]}
function reason(){
 if(!picked)return 'Select a record.'
 switch(kind(picked)){
  case 'Behavior':return 'Behavior definition only. No material constants.'
  case 'Reference':return 'Reference only. A complete supported property set is unavailable.'
 }
 const target=selectTarget()
 return target?target.check(picked):'Choose a solver and region to assign this material.'
}
// Inline confirmation for provisional records.
const review=document.createElement('div'),warning='background:#fff4e4;color:#5c3b00;border:1px solid #e2c18c;padding:8px 10px;overflow-wrap:anywhere'
review.id='mcReview';review.hidden=true;review.setAttribute('role','group');review.setAttribute('aria-label','Confirm provisional material')
review.style.cssText=warning+';display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 14px'
const reviewText=node(review,'span');reviewText.setAttribute('role','status');reviewText.style.flex='1 1 280px'
const reviewBack=node(review,'button','Go back'),reviewApply=node(review,'button','Apply provisional material')
reviewBack.id='mcReviewBack';reviewApply.id='mcReviewApply'
q('Apply').parentElement.after(review)
function closeReview(){review.hidden=true}
function status(){
 const issue=reason()
 closeReview()
 q('Apply').disabled=!!issue
 q('Reason').textContent=issue||(picked.status?'Provisional record. Confirmation required. ':'')+(selectTarget()?.hint?.(picked)||'Applies all six thermal and elastic constants.')
}
function choose(c,row){
 q('DeleteRow').hidden=true
 picked=c
 for(const el of q('Rows').children){
  el.classList.toggle('chosen',el===row)
  el.tabIndex=el===row?0:-1
 }
 q('Remove').disabled=!personal.includes(c)
 status()
 const detail=q('Detail')
 detail.replaceChildren();detail.scrollTop=0
 if(!c){node(detail,'p','Try a shorter grade or clear the filters.');return}
 node(detail,'div',c.origin+'  /  '+c.group).className='mcMeta'
 node(detail,'h3',c.name)
 if(c.status){
  const flag=node(detail,'p')
  flag.id='mcCaution';flag.style.cssText=warning
  node(flag,'b','Provisional. ');flag.append(c.caution)
 }
 node(detail,'p',c.note||(kind(c)==='Behavior'?'Behavior name in the published documentation.':'Published material name. Check the source for its formulation and conditions.'))
 const props=c.props
 if(Object.keys(props).length){
  const table=node(detail,'table')
  function add(name,val,unit){
   const r=node(table,'tr')
   node(r,'th',name);node(r,'td',number(val));node(r,'td',unit)
  }
  for(const [key,[label,unit,scale=1]] of Object.entries(fields))
   if(key in props)add(label,props[key]*scale,unit)
  props.ortho?.forEach((val,i)=>add(axes[i],val,i<3||i>=6?'MPa':''))
 }
 if(/^https:\/\//i.test(c.source)){
  const link=node(detail,'a','Open source ↗')
  link.href=c.source;link.target='_blank';link.rel='noopener noreferrer';link.title=c.source
 }else node(detail,'p',c.source)
 if(c.author||c.license){
  const adapted=c.origin!=='Personal'&&Object.keys(props).length?'adapted for GFEM':''
  node(detail,'small',[c.author,c.license,adapted].filter(Boolean).join(' · ')).id='mcCredit'
 }
 if(kind(c)==='Reference'&&!c.phase){
  const search=node(detail,'button','Find other records')
  search.onclick=()=>{
   q('Find').value=c.name.split(/[,(·]/)[0].trim()
   q('Origin').value=q('Group').value=q('Kind').value=''
   filtered();q('Find').focus()
  }
 }
}
document.addEventListener('click',ev=>{
 const button=ev.target.closest('[data-catalog]')
 if(!button)return
 if(!items.length)init()
 const here=document.querySelector('main>section:not([hidden])')?.id
 const key=button.dataset.catalog==='active'?here:button.dataset.catalog
 const keys=Object.keys(catalogTargets).filter(k=>k!=='tip'||p.tip)
 options('Target',[['','Browse only'],...keys.map(k=>[k,catalogTargets[k].label()])])
 q('Target').value=keys.includes(key)?key:''
 q('Find').value=q('Origin').value=q('Group').value=''
 q('Kind').value=key==='fluids'?'Liquid':key==='heat'?'Thermoelastic':''
 q('Local').open=false
 filtered();GFEMPages.open(modal,'Material library')
})
q('Close').onclick=()=>GFEMPages.close(modal)
q('Find').oninput=filtered
for(const id of ['Kind','Group','Origin'])q(id).onchange=filtered
q('Target').onchange=status
q('Prev').onclick=()=>page(start-limit)
q('Next').onclick=()=>page(start+limit)
q('Apply').onclick=()=>{
 if(reason())return status()
 if(picked.status!=='provisional')return apply()
 reviewText.textContent='Apply '+picked.name+' to '+selectTarget().label()+'? '+picked.caution
 review.hidden=false
 reviewBack.focus()
}
reviewBack.onclick=()=>{closeReview();q('Apply').focus()}
reviewApply.onclick=()=>{if(!review.hidden)apply()}
function apply(){
 if(reason())return status()
 try{
  const key=q('Target').value
  selectTarget().apply(picked)
  GFEMPages.close(modal)
  const active=key==='tip'?'lab':key
  if(document.getElementById(active).hidden)document.querySelector('[data-page="'+active+'"]').click()
 }catch(e){q('Reason').textContent=e.message}
}
function save(rows){
 if(rows.length>2500)throw Error('Personal library limit is 2,500 records.')
 personal=rows
 let stored=false
 try{
  if(writable){localStorage.setItem(storageKey,JSON.stringify(personal));stored=true}
 }catch{}
 q('Info').textContent=personal.length+' personal records. '+(stored?'Saved locally in this browser. Export a backup.':'Storage unavailable. Export before closing.')
 init()
 q('Find').value=''
 q('Origin').value=personal.length?'Personal':''
 filtered()
}
q('Export').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(personal,null,2)],{type:'application/json'}))
 a.download='gfem-materials.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
q('Remove').onclick=()=>{
 if(!personal.includes(picked))return
 const row=q('DeleteRow')
 row.querySelector('span').textContent='Delete '+picked.name+' from this browser?'
 row.hidden=false
 q('Keep').focus()
}
q('Keep').onclick=()=>{
 q('DeleteRow').hidden=true
 q('Remove').focus()
}
modal.oncancel=e=>{
 if(!review.hidden){
  e.preventDefault()
  reviewBack.click()
 }else if(!q('DeleteRow').hidden){
  e.preventDefault()
  q('Keep').click()
 }
}
q('ConfirmDelete').onclick=()=>{
 if(!q('DeleteRow').hidden&&personal.includes(picked))save(personal.filter(r=>r!==picked))
}
q('Template').onclick=()=>downloadText('materials-template.csv','name,source,E_MPa,nu,rho_kg_m3,alpha_ppm_K,k_W_m_K,cp_J_kg_K,note\r\n')
q('Browse').onclick=()=>q('File').click()
q('File').onchange=async e=>{
 const file=e.target.files[0],fmt=q('Format').value
 if(!file)return
 try{
  if(file.size>10*1024*1024)throw Error('Maximum import size is 10 MiB.')
  const input=await file.text()
  const add=validate(fmt==='json'?JSON.parse(input):fmt==='csv'?readCSVcards(input,file.name):fmt==='ansys'?readAnsysCards(input,file.name):readAbaqusCards(input,fmt,file.name))
  if(!add.length)throw Error('No materials found.')
  save([...add,...personal])
 }catch(err){q('Info').textContent='Import failed. '+err.message}
 e.target.value=''
}
const form=q('Form')
form.noValidate=true
const quantities={
 E:['stress','210 GPa'],rho:['density','7.85 g/cm³'],
 k:['conductivity','0.045 W/(mm·K)'],cp:['specificHeat','0.46 kJ/(kg·K)']
}
function cardValue(input){
 const [name,unit,scale=1]=fields[input.name]
 const entry=quantities[input.name]
 if(!entry)return input.valueAsNumber/scale
 const preview=input.nextElementSibling
 input.removeAttribute('aria-invalid')
 if(!input.value){preview.textContent='e.g. '+entry[1];return}
 try{
  const value=GFEMQuantity.parse(input.value,entry[0],unit)
  if(value<=0||value/scale===0)throw Error('Enter a positive value in range.')
  preview.textContent='= '+number(value)+' '+unit
  return value/scale
 }catch(e){
  input.setAttribute('aria-invalid','true')
  preview.textContent=e.message
  throw Error(name+' — '+e.message)
 }
}
for(const key of ['E','nu','rho','alpha','k','cp']){
 const [name,unit]=fields[key]
 const label=node(q('Inputs'),'label',name+(unit?' · '+unit:''))
 const input=node(label,'input')
 input.name=key;input.type='number';input.step='any'
 input.required=['E','nu','rho'].includes(key)
 if(!input.required)input.placeholder='Optional'
 if(quantities[key]){
  input.type='text';input.spellcheck=false
  input.setAttribute('aria-label',label.textContent)
  const hint=node(label,'small')
  hint.id='mcUnit'+key;hint.setAttribute('aria-live','polite')
  input.setAttribute('aria-describedby',hint.id)
  input.oninput=()=>{
   q('Error').textContent=''
   try{cardValue(input)}catch{/* The field displays the parse error. */}
  }
 }
}
q('New').onclick=()=>{
 form.reset();form.elements.namedItem('name').value=picked?.name||''
 for(const key of Object.keys(quantities))cardValue(form.elements.namedItem(key))
 q('Error').textContent='';GFEMPages.open(q('Create'),'New isotropic material')
}
q('Cancel').onclick=()=>GFEMPages.close(q('Create'))
form.onsubmit=ev=>{
 ev.preventDefault()
 const invalid=form.querySelector(':invalid')
 if(invalid){
  q('Error').textContent=(invalid.getAttribute('aria-label')||invalid.closest('label').textContent.trim())+' — '+invalid.validationMessage
  invalid.focus()
  return
 }
 try{
  const f=new FormData(form),props={}
  for(const input of q('Inputs').querySelectorAll('input'))if(input.value)props[input.name]=cardValue(input)
  const [card]=validate([{name:f.get('name'),source:f.get('source'),note:f.get('note')||'User-defined isotropic properties.',group:'Custom',props}])
  save([card,...personal]);GFEMPages.close(q('Create'))
  q('Kind').value=kind(card);filtered()
 }catch(e){q('Error').textContent=e.message;form.querySelector('[aria-invalid=true]')?.focus()}
}
q('Notices').onclick=()=>{q('Credits').querySelector('pre').textContent=materialCredits;GFEMPages.open(q('Credits'),'Data notices')}
})()
