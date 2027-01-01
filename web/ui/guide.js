;(()=>{
const rows=globalThis.studyGuide
const dialog=document.createElement('dialog')
dialog.id='studyGuide'
dialog.setAttribute('aria-labelledby','guideTitle')
dialog.innerHTML=`<div class="gdHeading"><strong id="guideTitle">Study guide</strong>
 <span>GFEM Mechanical 0.18</span><button aria-label="Close study guide">✕</button></div>
<div class="gdFilters">
 <label>Task or capability<input type="search" autofocus placeholder="e.g. gravity, STEP, fatigue"></label>
 <label>Discipline<select id="gdSection"><option value="">All disciplines</option></select></label>
 <label>Workflow<select id="gdScope"><option value="">All workflows</option></select></label>
</div>
<div class="gdBody"><table><thead><tr><th>Task</th><th>Available today</th><th>Still missing</th></tr></thead><tbody></tbody></table></div>
<div class="gdHelp" role="status"></div>`
document.body.append(dialog)
const $=s=>dialog.querySelector(s)
const section=$('#gdSection'),scope=$('#gdScope'),text=$('input'),entries=$('tbody')
for(const [k,sel] of [[0,section],[3,scope]])
 for(const opt of new Set(rows.map(v=>v[k])))sel.add(new Option(opt,opt))
function append(p,t,label){
 const e=document.createElement(t)
 if(label)e.textContent=label
 p.append(e)
 return e
}
function update(){
 const terms=text.value.toLowerCase().trim().split(/\s+/)
 const set=rows.filter(r=>(!section.value||section.value===r[0])&&(!scope.value||scope.value===r[3])&&terms.every(s=>r.join(' ').toLowerCase().includes(s)))
 entries.replaceChildren()
 for(const [group,name,id,kind,current,missing] of set){
  const tr=append(entries,'tr'),task=append(tr,'td')
  append(task,'strong',name);append(task,'div',group+'  /  '+kind)
  if(id){
   const page=document.querySelector('[data-page="'+id+'"]')
   append(task,'button','Open '+page.textContent.trim()+' →').onclick=()=>{
    GFEMPages.close(dialog);page.click()
   }
  }
  append(tr,'td',current);append(tr,'td',missing)
 }
 $('.gdBody').scrollTop=0
 $('.gdHelp').textContent=set.length?set.length+' of '+rows.length+' tasks    ·    Open a workspace without replacing your current case.':'No matching tasks. Clear a filter or change the search.'
}
$('button').onclick=()=>GFEMPages.close(dialog)
document.getElementById('studyHelp').onclick=()=>{text.value=scope.value=section.value='';update();GFEMPages.open(dialog,'Study guide')}
text.oninput=section.onchange=scope.onchange=update
})()
