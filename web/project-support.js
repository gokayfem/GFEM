// Edit one restraint without changing its scope, coordinate system or the
// other load cases. Project snapshots are immutable, including array entries.
function projectSupport({node,dialog,info,row,edit,status,get},{study,model,part},index){
 const original=get().p,support=model.supports[index]
 if(!support)throw Error('Select an existing support.')
 const source=study.loadcase==null?'Part defaults':GFEMProject.lookup(original.cases,study.loadcase).name
 const ids=new Set(support.nodes??model.groups[support.group].flat())
 const active=new Uint8Array(model.nodes.length)
 for(const element of model.elements){
  const t=ElementLibrary.types[element.type]
  const mask=t.dofs?t.dofs.reduce((bits,d)=>bits|(1<<d),0):(1<<t.dim)-1
  for(const i of element.nodes)active[i]|=mask
 }
 let common=63,any=0
 for(const i of ids){common&=active[i];any|=active[i]}
 const local=support.basis
 const axisymmetric=!local&&(model.elements[0].mode??model.mode)==='axisym'
 const axes=axisymmetric?['Radial','Axial','Z']:['X','Y','Z']
 dialog('Edit support '+(index+1),'Apply changes',body=>{
  info(body,(support.group??'Node list')+' · '+ids.size+(ids.size===1?' node':' nodes')+' · '+source)
  info(body,'Enter 0 to hold a component fixed. Leave it blank for free motion. A nonzero value prescribes motion in the indicated unit.')
  if(local){
   node(body,'h3','Local axes in global coordinates')
   local.forEach((v,i)=>node(row(body,axes[i]),'span',v.join(', ')))
  }
  node(body,'h3',local?'Local components':'Global components')
  info(body,'Choose a unit or enter one directly, such as 25 µm or 2 deg. Blank stays free when the unit changes.')
  const fields=[],translations=GFEMMeasure.group(body,'length','Translation unit')
  let rotation
  for(let j=0;j<6;j++){
   // A local direction requires every global component in its basis row.
   const required=local?local[j%3].reduce((bits,v,k)=>v===0?bits:bits|(1<<(k+j-j%3)),0):1<<j
   const value=support.values[j]??null
   if(j>=3&&!(required&any)&&value===null)continue
   if(j>=3&&!rotation)rotation=GFEMMeasure.group(body,'angle','Rotation unit')
   const label=j<3?axes[j]+' · mm':'Rotation '+axes[j-3]+' · rad'
   const field=node(row(body,label),'input')
   field.id='pjSupport'+j
   field.type='number';field.step='any'
   const inactive=(common&required)!==required
   field.disabled=inactive&&!(any&required)
   field.placeholder=field.disabled?'Inactive':'Free'
   if(value!==null&&!field.disabled)field.value=value
   ;(j<3?translations:rotation).attach(field)
   fields.push({field,j,inactive,value})
  }
  if(fields.some(f=>f.inactive))info(body,'Only directions active at every selected node can receive a nonzero value. Inactive components are ignored.')
  info(body,'Changes apply to all studies using '+source+'. Run those studies again to update results.')
  return ()=>{
   if(get().p!==original||get().id!==study.id)throw Error('The study changed. Reopen the support to edit it.')
   const values=support.values.slice()
   let changed=false
   for(const {field,j,inactive,value} of fields){
    if(field.disabled)continue
    let next
    try{next=GFEMMeasure.read(field)}catch(e){field.focus();throw e}
    if(next===value)continue
    if(next!==null&&!Number.isFinite(next)){
     field.focus()
     throw Error('Enter a finite number or clear the field for free motion.')
    }
    if(inactive&&next!==null&&(local||next!==0)){
     field.focus()
     throw Error('This component is inactive on one or more selected nodes.')
    }
    while(values.length<=j)values.push(null)
    values[j]=next;changed=true
   }
   if(!changed)return status('Support unchanged.')
   if(!values.some((v,j)=>v!==null&&(local||any&(1<<j))))throw Error('Prescribe at least one active component. Enter 0 to fix it.')
   const supports=model.supports.slice()
   supports[index]={...support,values}
   const candidate={...model,supports}
   // Preview catches contradictory Cartesian values. Local constraints and
   // coupling equations are checked during elimination before a solve.
   if(axisymmetric||candidate.equations?.length||supports.some(s=>s.basis))ElementLibrary.prepare(candidate)
   else ElementLibrary.preview(candidate)
   edit(d=>{
    if(study.loadcase==null)GFEMProject.lookup(d.parts,part.id).model=candidate
    else{
     const i=d.cases.findIndex(c=>c.id===study.loadcase)
     d.cases[i]={...d.cases[i],supports}
    }
   })
   status('Updated support '+(index+1)+' in '+source+'. Run the study to refresh results.')
  }
 })
}
