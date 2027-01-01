// Project impact contacts. Keep the current study unchanged until Apply.
function projectContact({node,button,dialog,info,edit,get,status}){
 const fields=['master','slave','penalty','friction']
 const overlap=(a,b)=>{for(const v of a)if(b.has(v))return true;return false}
 const key=face=>face.slice().sort((a,b)=>a-b).join(',')
 function surfaces(model,part){
  const bounds=GFEMProject.display(part).bounds,groups=new Map()
  for(const [name,list] of Object.entries(model.groups||{})){
   if(!name.trim()||!list.length||!list.every(f=>Array.isArray(f)&&f.length===3&&bounds.get(key(f))?.e.e.type==='Tet4'))continue
   const faces=new Set(list.map(key))
   if(faces.size===list.length)groups.set(name,{faces,nodes:new Set(list.flat())})
  }
  return groups
 }
 return (parent,{study,model,part})=>{
  if(study.kind!=='impact')return
  const o=study.options,legacy=fields.some(k=>k in o&&!(k==='friction'&&o[k]===0))
  const listed='pairs' in o,pairs=listed?o.pairs:legacy?[o]:[]
  node(parent,'h3','Contact pairs')
  if(listed&&(!Array.isArray(pairs)||pairs.length>32||fields.some(k=>k in o)||pairs.some(p=>!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!fields.includes(k))))){
   info(parent,'Repair the contact settings in Options JSON. Use either pairs or single contact fields.')
   return
  }
  const groups=surfaces(model,part)
  pairs.forEach(({master,slave,penalty,friction=0},index)=>{
   const m=groups.get(master),s=groups.get(slave)
   info(parent,'Pair '+(index+1)+' · '+master+' → '+slave+' · '+(m&&s?
    m.faces.size+' master triangles × '+s.nodes.size+' slave nodes':'Check face groups')+' · '+penalty+' N/mm · μ '+friction)
  })
  if(!pairs.length)info(parent,'No contact. Bodies can pass through one another.')
  const tools=node(parent,'div',null,'pjbuttons')
  const open=button(tools,'Edit contact pairs…',()=>dialog('Impact contact pairs','Apply pairs',body=>{
   const source=get().p
   info(body,'Choose disjoint exterior groups. Slave nodes project onto master triangles. Enter a positive penalty and friction from 0 to 2. Friction acts in row order. Remove all rows to disable contact.')
   const table=node(body,'table')
   table.id='pjPairTable'
   table.setAttribute('aria-label','Contact pairs')
   const header=table.createTHead().insertRow()
   for(const [label,width] of [['Master',27],['Slave',27],['Penalty · N/mm',18],['Friction',14],['Actions',14]]){
    const h=node(header,'th',label);h.scope='col';h.style.width=width+'%'
   }
   const rows=table.createTBody()
   const add=button(body,'Add pair',()=>append({}),'AddPair')
   const refresh=()=>{add.disabled=rows.rows.length>=32}
   function append(pair){
    const tr=rows.insertRow()
    function face(label,value,kind){
     const cell=tr.insertCell(),q=node(cell,'select'),count=node(cell,'div')
     q.style.width='100%';q.setAttribute('aria-label',label)
     q.add(new Option(value!=null&&!groups.has(value)?'Missing · '+value:'Choose…',''))
     for(const name of groups.keys())q.add(new Option(name,name))
     q.value=groups.has(value)?value:''
     q.onchange=()=>{
      const g=groups.get(q.value)
      count.textContent=g?g[kind].size+(kind==='faces'?' triangles':' nodes'):'—'
     }
     q.onchange()
     return q
    }
    function number(label,value){
     const q=node(tr.insertCell(),'input')
     q.type='number';q.step='any';q.value=value??'';q.setAttribute('aria-label',label)
     return q
    }
    const a=face('Master',pair.master,'faces'),b=face('Slave',pair.slave,'nodes')
    const k=number('Penalty',pair.penalty),mu=number('Friction',pair.friction??0)
    mu.min=0;mu.max=2
    button(tr.insertCell(),'Remove',()=>{tr.remove();refresh()})
    tr.read=()=>({master:a.value,slave:b.value,penalty:k.valueAsNumber,friction:mu.valueAsNumber})
    refresh()
   }
   pairs.forEach(append)
   refresh()
   return ()=>{
    if(get().p!==source||get().id!==study.id||o.restart)throw Error('Study changed. Reopen the editor.')
    const next=Array.from(rows.rows,tr=>tr.read()),seen=[]
    if(next.length>32)throw Error('Use at most 32 contact pairs.')
    let queries=0
    next.forEach(({master,slave,penalty,friction},i)=>{
     const label='Pair '+(i+1)+' · ',m=groups.get(master),s=groups.get(slave)
     if(!m||!s)throw Error(label+'choose both face groups.')
     if(overlap(m.nodes,s.nodes))throw Error(label+'groups must have no shared nodes.')
     if(!Number.isFinite(penalty)||penalty<=0)throw Error(label+'enter a positive penalty.')
     if(!Number.isFinite(friction)||friction<0||friction>2)throw Error(label+'enter friction between 0 and 2.')
     const prior=seen.findIndex(p=>overlap(p.m.faces,m.faces)&&overlap(p.s.nodes,s.nodes)||
      overlap(p.m.faces,s.faces)&&overlap(p.s.faces,m.faces))
     if(prior>=0)throw Error(label+'duplicate or reversed contact with pair '+(prior+1)+'.')
     seen.push({m,s})
     queries+=m.faces.size*s.nodes.size
    })
    if(queries>1e7)throw Error('Contact search exceeds 10 million tests per step.')
    edit(d=>{
     const options=GFEMProject.lookup(d.studies,study.id).options
     for(const key of fields)delete options[key]
     if(next.length)options.pairs=next
     else delete options.pairs
    })
    status('Contact pairs updated. Run the study to refresh results.')
   }
  }),'Pairs')
  open.disabled=!!o.restart
  if(o.restart)info(parent,'Clear the checkpoint to edit contact pairs.')
  else if(groups.size<2)info(parent,'Define at least two named exterior Tet4 face groups in Elements.')
 }
}

