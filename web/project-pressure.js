// Pressure samples are study inputs. Never bake them into a reusable load case.
function projectPressure({node,button,dialog,info,row,get,edit,status}){
 function parse(text){
  const values=[]
  let unit='MPa',header=false
  for(const [i,line] of text.split(/\r?\n/).entries()){
   if(!line.trim())continue
   const fields=line.split(/[,\t]/).map(x=>x.trim())
   const [id,p]=fields
   if(fields.length!==2)throw Error('Line '+(i+1)+' · Separate the node ID and pressure with a tab or comma.')
   try{
    if(!values.length&&!header&&/^node(?:[ _]?id)?$/i.test(id)){
     header=true
     unit=p.replace(/^pressure[ _]?/i,'').replace(/^\((.+)\)$/,'$1').trim()
     GFEMQuantity.convert(1,'stress',unit,'MPa')
     continue
    }
    if(!/^\d+$/.test(id)||!Number.isSafeInteger(+id))throw Error('Enter an integer node ID.')
    values.push([+id,GFEMQuantity.parse(p,'stress',unit,'MPa')])
   }catch(e){throw Error('Line '+(i+1)+' · '+e.message)}
  }
  return values
 }
 return (parent,{model,study,part})=>{
  if(study.kind!=='structural'||model.modal||model.steps||model.transient)return
  const {pressureMaps:maps=[]}=study.options
  node(parent,'h3','Surface pressure maps')
  if(!Array.isArray(maps)||maps.some(m=>typeof m?.group!=='string'||!Array.isArray(m.values)||
   m.values.some(pair=>!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isFinite)))){
   info(parent,'Repair pressureMaps in Options JSON. Each map needs a group and [node ID, MPa] rows.')
   return
  }
  const groups=new Map()
  if(Object.keys(model.groups||{}).length){
   const {bounds}=GFEMProject.display(part)
   for(const [name,faces] of Object.entries(model.groups)){
    if(name.trim()&&faces.length&&faces.every(ids=>{
     if(!Array.isArray(ids))return false
     const f=bounds.get(ids.slice().sort((a,b)=>a-b).join(','))
     return f?.e.t.dim===3&&[3,4].includes(f.nc)&&f.inds.length===f.nc
    }))groups.set(name,faces)
   }
  }
  if(!groups.size)info(parent,'Define a named exterior face group on a first-order solid in Elements.')
  if(!groups.size&&!maps.length)return
  info(parent,'Maps add pressure to the selected structural case. They stay with this study and are excluded from load case snapshots. Positive MPa acts inward.')
  const source=get().p
  function save(next){
   if(get().p!==source||get().id!==study.id)throw Error('Study changed. Reopen the editor.')
   if(next.length)GFEMPressureMap.compile(model,next)
   edit(d=>{
    const o=GFEMProject.lookup(d.studies,study.id).options
    if(next.length)o.pressureMaps=next
    else delete o.pressureMaps
   })
   status('Pressure maps updated. Run the study to refresh results.')
  }
  function open(index){
   const map=maps[index]
   dialog(map?'Edit pressure map':'Add pressure map','Apply map',body=>{
    const group=node(row(body,'Surface group'),'select')
    for(const name of groups.keys())group.add(new Option(name,name))
    if(map&&!groups.has(map.group))group.add(new Option('Missing · '+map.group,map.group))
    group.value=map?.group??Array.from(groups.keys()).find(g=>!maps.some(m=>m.group===g))??group.value
    info(body,'Paste CSV or TSV with one row per surface node. Node IDs start at zero. Use a decimal point. Switching surfaces preserves your edits until you reset the template.')
    info(body,'Pressure defaults to MPa. Set the column unit in the header (Node ID,psi) or override it on any row (16,250 kPa). Applied values are stored in MPa.')
    const tools=node(body,'div',null,'pjbuttons')
    const area=node(body,'textarea')
    area.setAttribute('aria-label','Node ID and pressure in MPa')
    area.spellcheck=false
    function fill(values){area.value='Node ID\tMPa\n'+values.map(pair=>pair.join('\t')).join('\n')}
    function reset(){fill([...new Set(groups.get(group.value).flat())].sort((a,b)=>a-b).map(id=>[id,0]))}
    const template=button(tools,'Reset to zero template',reset,'PressureTemplate')
    const summary=node(tools,'span')
    group.onchange=()=>{
     const faces=groups.get(group.value)
     template.disabled=!faces
     summary.textContent=faces?new Set(faces.flat()).size+' nodes required':'Choose a valid surface.'
    }
    group.onchange()
    if(map)fill(map.values)
    else reset()
    return ()=>{
     const next=maps.slice()
     next[index]={group:group.value,values:parse(area.value)}
     save(next)
    }
   })
  }
  maps.forEach(({group,values},i)=>{
   const tools=node(parent,'div',null,'pjbuttons')
   const title=node(tools,'span',group+' · '+values.length+' nodes · MPa')
   title.style.overflowWrap='anywhere'
   button(tools,'Edit',()=>open(i),'EditPressure'+i)
   button(tools,'Remove',()=>save(maps.filter((_,j)=>j!==i)),'RemovePressure'+i)
  })
  button(node(parent,'div',null,'pjbuttons'),'Add pressure map…',()=>open(maps.length),'AddPressure').disabled=!groups.size
 }
}
