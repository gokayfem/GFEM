// These reads use existing controls only. Initializing a module can itself run a study.
;(()=>{
'use strict'
const byId=id=>document.getElementById(id)
const pages=new Map([...document.querySelectorAll('#pages [data-page]')].map(b=>[b.dataset.page,b.textContent.trim()]))
const opened=new Set([document.querySelector('#pages .on').dataset.page])
byId('pages').addEventListener('click',e=>{
 const page=e.target.closest('[data-page]')?.dataset.page
 if(pages.has(page))opened.add(page)
})
const fields={geometry:'geoKind geoStats geoStatus',
 lab:'arch enhanced n field stressOutput counts',project:'pjfield pjUnits pjmeshStats',
 elements:'eltitle elmode elquantity elwire eldots elmag',
 fluids:'flCase flScheme flRes flDt flIterations flRho flNu flField flCount flTime',
 remesh:'rmSource rmmode rmlength rmpreserve rmlimit rmdeviation rmcrease rmnodes rmtris rmquads rmarea rmcomponents',
 printing:'prSource prProfile prUp prMaterial prNozzle prLayer prWalls prFill prSize',
 import:'miCounts miDisplay miE miNu miSupport miMode miFx miFy miFz',
 motion:'motField motTime motForce motTorque motE motMode motScale',
 heat:'htTemp htClock htMethod htK htCp htRho htE htNu htLength htForce htStress',
 coupon:'cpPhase cpStrain cpStress cpForce cpE cpNu cpY cpH cpPeak',
 points:'ptModel ptCursor ptX ptY ptValue',cycle:'cyE cyY cyH cyA'
}
function current(){
 const workspace=document.querySelector('#pages .on').dataset.page
 const subpage=byId('gfemSubpages').hidden?null:document.querySelector('#gfemSubpages .subTrail span')?.textContent.split('  /  ').slice(1).join(' / ')
 return {workspace,label:pages.get(workspace),subpage}
}
function describe(){
 return [...pages].map(([workspace,label])=>({workspace,label,opened:opened.has(workspace),edits:workspace==='project'||workspace==='geometry'}))
}
function inspect(workspace){
 if(!pages.has(workspace))throw Error('Unknown workspace. Use describe to see the available IDs.')
 const out={workspace,label:pages.get(workspace),opened:opened.has(workspace),controls:[]}
 if(!out.opened)return out
 for(const id of fields[workspace].split(' ')){
  const el=byId(id)
  if(!el||!byId(workspace).contains(el)||el.closest('[hidden]')&&el.closest('[hidden]')!==byId(workspace))continue
  let value
  if(el.tagName==='SELECT')value=el.selectedOptions[0]?.textContent
  else if(el.type==='checkbox')value=el.checked
  else if(el.type==='number'||el.type==='range')value=Number.isFinite(el.valueAsNumber)?el.valueAsNumber:null
  else if(!el.children.length&&!el.matches('textarea,input'))value=el.textContent
  else continue
  const label=el.getAttribute('aria-label')||el.title||el.closest('label')?.firstChild?.nodeValue?.trim()||id
  out.controls.push({id,label:label.slice(0,90),value:typeof value==='string'?value.trim().slice(0,120):value})
 }
 out.scope='Current display and settings only. May include unsolved edits or values from an earlier run.'
 return out
}
let marked
function locate(workspace,control){
 const here=current()
 if(here.workspace!==workspace||here.subpage)throw Error('Open the requested workspace before locating this control.')
 if(!inspect(workspace).controls.some(item=>item.id===control))throw Error('Use a control ID from inspect.')
 const el=byId(control)
 if(!el.getClientRects().length)throw Error('That control is hidden. Open its inspector first.')
 marked?.classList.remove('gfem-located')
 marked=el;el.classList.add('gfem-located')
 el.scrollIntoView({block:'nearest',inline:'nearest'})
 setTimeout(()=>el.classList.remove('gfem-located'),5000)
}
globalThis.GFEMAgentWorkspaces={current,describe,inspect,locate}
})()
