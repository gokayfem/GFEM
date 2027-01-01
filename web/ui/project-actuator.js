// Actuator groups are copied to explicit zero-based solver IDs on Apply.
function projectActuator({node,button,dialog,info,row,edit,get,status}){
 const axes=['X','Y','Z']
 function readNodes(text,model,axis){
  const used=new Set(model.elements.flatMap(e=>e.nodes)),ids=new Set(),count=model.nodes.length
  if(!text.trim())throw Error('Choose at least one actuator node.')
  for(const token of text.trim().split(/\s*,\s*|\s+/)){
   const match=/^(\d+)(?:-(\d+))?$/.exec(token)
   if(!match)throw Error('Use node IDs or inclusive ranges such as 2, 4-7.')
   const first=Number(match[1]),last=Number(match[2]??first)
   if(last<first||last>=count)throw Error('Use ascending node IDs within 0–'+(count-1)+' for each range.')
   for(let i=first;i<=last;i++){
    if(ids.has(i))throw Error('Duplicate node '+i+'.')
    if(!used.has(i))throw Error('Node '+i+' is outside the solid mesh.')
    ids.add(i)
   }
  }
  for(const s of model.supports??[]){
   if(s.basis||!s.values?.every(v=>v===null||v===0))throw Error('Use only zero Cartesian supports.')
   if(s.values[axis]==null)continue
   for(const i of s.nodes??model.groups?.[s.group]?.flat()??[])
    if(ids.has(i))throw Error('Node '+i+' is already fixed along '+axes[axis]+'.')
  }
  return [...ids]
 }
 return (parent,{model,study})=>{
  const cyclic=study.kind==='cyclic'
  if(!cyclic&&study.kind!=='solidPath')return
  const o=study.options,turns=Array.isArray(o.turns)?o.turns:[],ids=Array.isArray(o.nodes)?o.nodes:[]
  node(parent,'h3','Displacement control')
  info(parent,ids.length+' nodes · '+(cyclic?
   (axes[o.axis]??'Choose axis')+' · '+turns.length+' targets × '+(o.increments??'?')+' increments':
   '−Y · '+(o.travel??'?')+' mm over '+(o.steps??'?')+' increments'))
  if(model.loads?.length)info(parent,'Remove applied loads before solving. The actuator supplies the force.')
  button(node(parent,'div',null,'pjbuttons'),'Edit actuator…',()=>dialog('Displacement control','Apply actuator',body=>{
   const source=get().p
   function number(parent,value){
    const q=node(parent,'input')
    q.type='number';q.step='any';q.value=value??''
    return q
   }
   const axis=node(row(body,'Global axis'),'select')
   axes.forEach((a,i)=>axis.add(new Option(cyclic?a:'−'+a,i)))
   axis.value=cyclic?(o.axis??''):1;axis.disabled=!cyclic
   const groups=node(row(body,'Copy nodes from group'),'select')
   groups.add(new Option('Custom IDs',''))
   const choices=[]
   for(const [name,faces] of Object.entries(model.groups??{})){
    if(!Array.isArray(faces)||!faces.length)continue
    const nodes=[...new Set(faces.flat())]
    groups.add(new Option(name+' · '+nodes.length+' nodes',choices.push(nodes)-1))
   }
   groups.disabled=!choices.length
   const nodes=node(row(body,'Node IDs · zero-based'),'input')
   nodes.value=ids.join(', ')
   info(body,'Use IDs from 0 to '+(model.nodes.length-1)+' separated by commas or spaces. Ranges include both ends. Group copies stay fixed when groups change.')
   const preview=info(body,'')
   function update(){
    try{
     const selection=readNodes(nodes.value,model,axis.selectedIndex)
     preview.textContent=selection.length+' nodes selected · '+selection.slice(0,10).join(', ')+(selection.length>10?' …':'')
    }catch(e){preview.textContent=e.message}
   }
   groups.onchange=()=>{
    if(groups.value!=='')nodes.value=choices[groups.value].join(', ')
    update()
   }
   nodes.oninput=()=>{groups.value='';update()}
   axis.onchange=update
   update()
   const travel=cyclic?null:number(row(body,'Downward travel · mm'),o.travel)
   const steps=number(row(body,cyclic?'Increments per target':'Increments · 2–1000'),cyclic?o.increments:o.steps)
   steps.step=1;steps.min=cyclic?1:2;steps.max=1000
   let rows
   if(cyclic){
    info(body,'Motion starts at zero. Enter signed absolute displacements in order. Use at least two targets and include a nonzero value.')
    const total=info(body,'')
    const table=node(body,'table'),head=table.createTHead().insertRow()
    for(const title of ['Target','Displacement · mm','Actions'])node(head,'th',title)
    rows=table.createTBody()
    const add=button(body,'Add target',()=>append('').focus(),'AddTarget')
    function refresh(){
     add.disabled=rows.rows.length>=1000
     total.textContent='Total increments · '+(rows.rows.length*steps.valueAsNumber||0)+' / 1000'
    }
    function append(value){
     const tr=rows.insertRow()
     tr.insertCell()
     const q=number(tr.insertCell(),value)
     button(tr.insertCell(),'Remove',()=>{
      const start=tr.sectionRowIndex
      tr.remove()
      for(let i=start;i<rows.rows.length;i++)rows.rows[i].cells[0].textContent=i+1
      refresh()
     })
     tr.cells[0].textContent=rows.rows.length
     q.setAttribute('aria-label','Displacement · mm')
     refresh()
     return q
    }
    turns.forEach(append)
    steps.oninput=refresh
    refresh()
   }
   return ()=>{
    if(get().p!==source||get().id!==study.id)throw Error('Study changed. Reopen the editor.')
    const a=axis.selectedIndex,n=steps.valueAsNumber
    if(a<0)throw Error('Choose a global axis.')
    const next={nodes:readNodes(nodes.value,model,a)}
    if(cyclic){
     const values=Array.from(rows.rows,tr=>tr.querySelector('input').valueAsNumber)
     if(values.length<2||values.length>1000||!values.every(Number.isFinite)||!values.some(v=>v!==0))
      throw Error('Enter 2–1000 numeric targets including a nonzero displacement.')
     if(!Number.isInteger(n)||n<1||n*values.length>1000)throw Error('Use positive integer increments with at most 1000 total steps.')
     Object.assign(next,{axis:a,turns:values,increments:n})
    }else{
     if(!Number.isFinite(travel.valueAsNumber)||travel.valueAsNumber<=0)throw Error('Enter a positive downward travel.')
     if(!Number.isInteger(n)||n<2||n>1000)throw Error('Use 2–1000 whole increments.')
     Object.assign(next,{steps:n,travel:travel.valueAsNumber})
    }
    edit(d=>{Object.assign(GFEMProject.lookup(d.studies,study.id).options,next)})
    status('Actuator updated. Run the study to refresh results.')
   }
  }),'Actuator')
 }
}
