// Names and editable dimensions follow the geometry groups used by the solver.
function syncParts(solved){
 $('enhanced').value=+!!p.hexI
 const propBox=$('dimensions')
 $('arch').parentNode.hidden=tab!=='geo'
 $('gmsh').hidden=tab!=='mesh'
 $('gmsh').disabled=!state
 if(tab==='geo'){
  const key=p.shaft?'shaft':p.flange?'flange':'eye'
  const defaults={spacing:79,large:20,small:14,thickness:16}
  const dims=p[key]??defaults
  const spec=p.shaft?{length:'Length',outer:'Barrel Ø',inner:'Bore Ø',seat:'Journal Ø'}:
   p.flange?{outer:'Plate Ø',bore:'Bore Ø',bolt:'Hole Ø',thick:'Plate thickness',length:'Total length'}:
   p.link?{spacing:'Center distance',large:'Large bore Ø',small:'Small bore Ø',thickness:'Large boss height'}:{}
  const tag=JSON.stringify([key,spec])
  if(propBox.dataset.tag!==tag){
   propBox.innerHTML=(isPart()?'<div class=captionRow>Dimensions (mm)</div>':'')+Object.entries(spec).map(([id,name])=>box(name,'geo_'+id,dims[id])).join('')
   propBox.dataset.tag=tag
  }
  for(const id of Object.keys(spec)){
   const el=$('geo_'+id)
   if(Number.isFinite(dims[id])){
    el.value=dims[id]
    el.removeAttribute('aria-invalid')
    el.setCustomValidity('')
   }else if(!el.matches('[aria-invalid=true]'))el.value=''
   el.onchange=()=>update(()=>{(p[key]??=clone(defaults))[id]=staticNumber(el)})
  }
  if(state&&isPart())$('measure').innerHTML+=prop('Mesh volume',fmt(state.volume/1000)+' cm³')+prop('Mass',fmt(state.massKg)+' kg')
  if(p.flange&&state)$('measure').innerHTML+=prop('Hub OD',fmt(.52*dims.outer)+' mm')+prop('Bolt circle',fmt(.76*dims.outer)+' mm')
  $('measure').insertAdjacentHTML('beforeend','<small>Choosing another geometry loads its example, including supports and loads. Undo restores the previous case. Dimension edits keep assignments.</small>')
 }
 propBox.hidden=tab!=='geo'
 const hasMap=solved&&boreSide()!=null
 $('boreField').hidden=!hasMap
 document.querySelector('[data-dock=bore]').hidden=!hasMap
 if(dock==='bore')showDock(hasMap?'bore':'')
 let detail=''
 if(solved&&['bc','results','contact','force','stress','def'].includes(tab)){
  if(p.bc==='pin'&&tab!=='force'){
   let side=1-p.base,forces=sum(state.ends[side].map(i=>state.R[i]))
   detail='<div class=captionRow>Driven pin  ·  '+label[side]+'</div>'+prop('Force on link',fmt(norm(forces))+' N')+prop('Peak pressure',fmt(Math.max(...state.pressure))+' MPa')+prop('Max. penetration',fmt(state.penetration*1e3)+' µm')+
    prop('Active nodes',state.active+' / '+state.ends[side].length)+prop('Penalty energy',fmt(state.jointEnergy*1e-3)+' J')+prop('Newton iterations',state.iterations)
  }
  if(p.bc==='bushing')detail+=prop('Mount energy',fmt(state.jointEnergy*1e-3)+' J')
  if(p.shaft)detail+='<div class=captionRow>Twist about X</div>'+prop('Tip − root',fmt(state.twist*180/Math.PI)+'°')
  if(p.flange&&(p.base===0||p.bc==='custom'))detail+='<div class=captionRow>Hole reactions</div>'+state.holes.map((ids,h)=>prop(holeNames[h],p.holes?.[h]===false?'Released':fmt(norm(sum(ids.map(i=>state.R[i]))))+' N')).join('')
  if(bearingId()>=0&&(tab==='force'||p.bc!=='pin')){
   const a=state.applied[bearingId()]
   detail+='<div class=captionRow>Bearing force  ·  Load '+(bearingId()+1)+'</div>'+prop('Loaded area',fmt(a.activeArea)+' mm²')+prop('Peak pressure',fmt(a.peak)+' MPa')
  }
 }
 $('jointReadout').innerHTML=detail
}
$('gmsh').onclick=()=>downloadText(part()+'.msh',toGmsh(state,label))


$('enhanced').onchange=e=>update(()=>p.hexI=e.target.value==='1')
