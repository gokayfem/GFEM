function projectTransform({node,button,dialog,info,row,edit},actions,{study,model,part}){
 if(study.kind!=='structural')return
 const T=GFEMTransform,P=GFEMProject
 const issue=study.temperature||study.material?'Select an unlinked structural study.':T.reason(model)
 const cmd=button(actions,'Rotate / move copy…',()=>{
  dialog('Rotate and move the active case','Create part',body=>{
   info(body,'Rotate around an axis through (0, 0, 0), then translate in global coordinates. Loads, support directions and the moment origin move with the part. Positive angles follow the right-hand rule.')
   const name=node(row(body,'New part'),'input')
   name.maxLength=200;name.value=part.name.slice(0,180)+' · rotated'
   function number(title,value,tag,scalar=false){
    const q=node(row(body,title),'input');q.id='pjRotate'+tag
    if(scalar){q.type='number';q.step='any'}
    q.value=value;return q
   }
   const angle=number('Angle · degrees',90,'Angle')
   const axis=['X','Y','Z'].map((k,i)=>number('Axis '+k,i===2?1:0,'Axis'+k,true))
   const offset=['X','Y','Z'].map(k=>number('Offset '+k+' · mm',0,k))
   info(body,'Angles default to degrees and offsets to mm. You can enter units such as 1 rad or 2 in. Axis components are unitless.')
   info(body,'Creates one independent mesh and structural study. The original part, recipe, load cases and results remain unchanged. Other studies and the geometry recipe stay with the original.')
   return ()=>{
    if(!name.value.trim())throw Error('Enter a name for the new part.')
    const motion={angle:GFEMQuantity.parse(angle.value,'angle','°'),axis:axis.map(x=>x.valueAsNumber),
     offset:offset.map(x=>GFEMQuantity.parse(x.value,'length','mm'))}
    const rotated=T.transform(model,motion)
    rotated.name=name.value.trim()
    const options=structuredClone(study.options)
    options.origin=T.point(options.origin??[0,0,0],motion)
    // Nodal pressure samples are scalar. Index order is unchanged.
    edit(d=>{
     const sid=P.addModel(d,rotated,'structural',options)
     if(part.bodyOf)d.parts.at(-1).bodyOf=part.bodyOf.slice()
     return sid
    })
   }
  })
 },'rotate')
 cmd.disabled=!!issue
 cmd.title=issue||'Create a rotated and translated copy of the active case'
}
