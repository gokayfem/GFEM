// Structured editors for study data. All fields remain drafts until Apply.
function projectData({node,button,dialog,info,row,status,safe,edit,get}){
 const types={temperature:'Temperature · °C',flux:'Flux · W/m²',h:'Film h · W/m²/K',emissivity:'Emissivity'}
 const own=(a,k)=>Object.prototype.hasOwnProperty.call(a,k)
 const tools=parent=>node(parent,'div',null,'pjbuttons')
 function ensure(ok,message){if(!ok)throw Error(message)}
 function number(s,label){
  const v=s.trim()
  ensure(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)&&Number.isFinite(Number(v)),label+' needs a finite number.')
  return Number(v)
 }
 function input(parent,label,value){
  const q=node(parent,'input')
  q.type='text';q.value=value??''
  q.setAttribute('aria-label',label)
  return q
 }
 function select(parent,label,options,value){
  const q=node(parent,'select')
  q.setAttribute('aria-label',label)
  for(const [k,v] of options)q.add(new Option(v,k))
  q.value=value
  q.style.width='100%'
  return q
 }
 function grid(parent,label,headers){
  const t=node(parent,'table')
  t.setAttribute('aria-label',label)
  const tr=t.createTHead().insertRow()
  for(const text of headers)node(tr,'th',text).scope='col'
  return t.createTBody()
 }
 function removeButton(tr,fn){
  const b=button(tr.insertCell(),'Remove',fn)
  b.style.padding='3px'
 }
 function save(s,options){
  const {id,p}=get()
  ensure(id===s.id&&JSON.stringify(GFEMProject.lookup(p.studies,id).options)===JSON.stringify(s.options),'The source study changed. Reopen the editor.')
  edit(d=>{GFEMProject.lookup(d.studies,s.id).options=options})
  status('Study inputs updated. Run the study to refresh results.')
 }
 function boundaries(model,s){
  const names=Object.keys(model.groups||{}).filter(k=>model.groups[k].length)
  const {boundaries:list=[],steps=0}=s.options
  ensure(Array.isArray(list),'Repair the boundaries array in Options JSON.')
  const fields=['group','ambient',...Object.keys(types)]
  for(const q of list)ensure(q&&typeof q==='object'&&Object.keys(q).every(k=>fields.includes(k))&&
   Object.keys(types).filter(k=>own(q,k)).length===1&&own(q,'ambient')===('h' in q||'emissivity' in q),
   'Repair the boundary fields in Options JSON.')
  dialog('Thermal boundaries','Apply boundaries',body=>{
   info(body,'Set conditions on named exterior regions. Positive flux enters the part. Surface loads add. Unlisted surfaces are insulated.')
   info(body,'Temperature and ambient default to °C. Flux defaults to W/m². Each value can include a unit, e.g. 68 °F, 293.15 K or 1.5 kW/m².')
   const rows=grid(body,'Thermal boundaries',['Region','Condition','Value','Ambient · °C','Actions'])
   rows.parentNode.id='pjBoundaryTable'
   function append(q){
    const tr=rows.insertRow()
    const kind=Object.keys(types).find(k=>own(q,k))
    const choices=names.map(k=>[k,k])
    if(!names.includes(q.group))choices.unshift(['','Choose region…'])
    const group=select(tr.insertCell(),'Region',choices,q.group)
    const type=select(tr.insertCell(),'Condition',Object.entries(types),kind)
    const value=input(tr.insertCell(),'Value',q[kind])
    const ambient=input(tr.insertCell(),'Ambient · °C',q.ambient)
    function refresh(){
     ambient.disabled=!['h','emissivity'].includes(type.value)
     ambient.placeholder=ambient.disabled?'—':'Required'
     value.title=types[type.value]
    }
    type.onchange=()=>{
     value.value=''
     ambient.value=''
     refresh();value.focus()
    }
    refresh()
    removeButton(tr,()=>tr.remove())
    tr.read=(i,seen)=>{
     const prefix='Boundary '+(i+1)+' · '
     ensure(names.includes(group.value),prefix+'choose a region.')
     const k=type.value
     const parse=(field,label,isTemp)=>{
      const result=field.value.split(',').map((x,j)=>{
       try{
        if(!isTemp)return GFEMQuantity.parse(x,'heatFlux','W/m²')
        const {value,unit}=GFEMQuantity.read(x,'temperature','°C')
        ensure(value>=GFEMQuantity.convert(0,'temperature','K',unit),'temperature below absolute zero.')
        return GFEMQuantity.convert(value,'temperature',unit,'°C')
       }catch(e){field.focus();throw Error(prefix+label+' '+(j+1)+' · '+e.message)}
      })
      ensure(result.length===1||result.length===steps,prefix+'enter a single value or one per time step.')
      return result.length===1?result[0]:result
     }
     const bc={group:group.value}
     if(ambient.disabled){
      bc[k]=parse(value,k,k==='temperature')
      if(k==='temperature'){
       for(const face of model.groups[group.value])for(const id of face){
        const prev=seen.get(id)
        if(prev!==undefined){
         const a=prev,b=bc[k]
         if(Array.isArray(a)||Array.isArray(b)){
          for(let j=0;j<steps;j++)ensure((a[j]??a)===(b[j]??b),prefix+'conflicting temperature at node '+id+'.')
         }else ensure(a===b,prefix+'conflicting temperature at node '+id+'.')
        }
        seen.set(id,bc[k])
       }
      }
     }else{
      bc[k]=number(value.value,prefix+types[k])
      ensure(bc[k]>0&&(k!=='emissivity'||bc[k]<=1),prefix+(k==='h'?'h must be positive.':'emissivity must be in (0, 1].'))
      bc.ambient=parse(ambient,'ambient',true)
     }
     return bc
    }
    return group
   }
   list.forEach(append)
   const add=button(tools(body),'Add condition',()=>append({group:names[0],temperature:''}).focus(),'AddBoundary')
   add.disabled=!names.length
   if(!names.length)info(body,'Create an exterior region in Elements first.')
   if(steps)info(body,'Temperature, flux and ambient accept a constant or '+steps+' comma-separated values. The first value applies at t = Δt.')
   return ()=>{
    ensure(rows.rows.length<=256,'Use up to 256 boundaries.')
    const seen=new Map()
    const boundaries=Array.from(rows.rows,(tr,i)=>tr.read(i,seen))
    ensure(steps||boundaries.some(b=>!('flux' in b)),'Steady heat needs a temperature or ambient exchange condition.')
    const next={...s.options,boundaries}
    if(next.interfaces?.length)GFEMProject.engine('thermal').checkInterfaces(model,next)
    save(s,next)
   }
  })
 }
 function interfaces(model,s){
  const groups=Object.keys(model.groups||{}).filter(k=>model.groups[k].length)
  const rules=[['conductance','W/(m²·K)'],['resistance','m²·K/W']]
  const {interfaces:list=[]}=s.options
  ensure(Array.isArray(list)&&list.every(q=>q&&Object.keys(q).every(k=>['from','to','conductance','resistance','nonmatching'].includes(k))&&
   (!own(q,'nonmatching')||typeof q.nonmatching==='boolean')&&
   own(q,'conductance')!==own(q,'resistance')),'Repair malformed interfaces in Options JSON.')
  dialog('Thermal interfaces','Apply interfaces',body=>{
   info(body,'Select coincident planar regions on disconnected solids. Matching requires identical face meshes with separate nodes. Nonmatching allows different subdivisions of the same area using triangles or parallelograms. Remove exterior conditions from interface faces first.')
   info(body,'Positive heat flows from the first group to the second. Choose conductance in W/(m²·K) or area-specific resistance in m²·K/W.')
   const rows=grid(body,'Thermal interfaces',['From','To','Property units','Value','Mesh','Actions'])
   rows.parentNode.id='pjInterfaceTable'
   const choices=[['','Select…'],...groups.map(k=>[k,k])]
   function append(q){
    const tr=rows.insertRow()
    const a=select(tr.insertCell(),'From region',choices,q.from)
    const b=select(tr.insertCell(),'To region',choices,q.to)
    const k=own(q,'resistance')?'resistance':'conductance'
    const type=select(tr.insertCell(),'Property units',rules,k)
    const value=input(tr.insertCell(),'Interface value',q[k])
    const mesh=select(tr.insertCell(),'Interface mesh',[['matching','Matching'],['nonmatching','Nonmatching']],q.nonmatching?'nonmatching':'matching')
    type.onchange=()=>{value.value='';value.focus()}
    removeButton(tr,()=>tr.remove())
    tr.read=()=>({from:a.value,to:b.value,[type.value]:number(value.value,'Interface value'),
     ...(mesh.value==='nonmatching'?{nonmatching:true}:{})})
    return a
   }
   list.forEach(append)
   const add=button(tools(body),'Add interface',()=>append({from:'',to:'',conductance:''}).focus(),'AddInterface')
   add.disabled=groups.length<2
   if(add.disabled)info(body,'Name two exterior groups in Elements first.')
   return ()=>{
    const next={...s.options,interfaces:Array.from(rows.rows,tr=>tr.read())}
    if(next.interfaces.length)GFEMProject.engine('thermal').checkInterfaces(model,next)
    else delete next.interfaces
    save(s,next)
   }
  })
 }
 function dataset(model,s){
  const o=s.options,table=own(o,'table')
  const headers=table?['Temperature','Rate','E','nu','rho','Yield','H']:['Strain','Stress']
  const labels=table?['°C','Rate · 1/s','E · MPa','ν','t/mm³','Y · MPa','H · MPa']:['Strain · mm/mm','Stress · MPa']
  const title=table?'Material states':'Uniaxial samples'
  const source=table?o.table.temperatures.flatMap((T,i)=>o.table.rates.map((r,j)=>{
   const p=o.table.values[i][j]
   ensure(Object.keys(p).every(k=>['E','nu','rho','plastic'].includes(k))&&(!p.plastic||Object.keys(p.plastic).every(k=>['yield','H'].includes(k))),'Repair unsupported material fields in Options JSON.')
   return [T,r,p.E,p.nu,p.rho??'',p.plastic?.yield??'',p.plastic?.H??'']
  })):o.samples??[]
  ensure(Array.isArray(source)&&source.every(a=>Array.isArray(a)&&a.length===headers.length),'Repair malformed rows in Options JSON.')
  dialog(title,'Apply data',body=>{
   info(body,table?'Enter one state for every temperature and rate pair. Use MPa for E, yield and hardening H. Leave density or both plastic fields blank consistently to omit them.':'Use increasing axial strain in mm/mm and stress in MPa. Include at least four positive strains spanning elastic and yielded regions.')
   const bar=tools(body)
   const panel=node(body,'div')
   let read
   function gridMode(data){
    if(data.length>300){document.getElementById('pjDialogError').textContent='For more than 300 rows, use the CSV editor.';return}
    panel.replaceChildren()
    const rows=grid(panel,title,[...labels,'Actions'])
    rows.parentNode.id='pjDataTable'
    function append(values){
     const tr=rows.insertRow()
     const cells=headers.map((label,i)=>input(tr.insertCell(),label,values[i]))
     removeButton(tr,()=>tr.remove())
     return cells[0]
    }
    data.forEach(append)
    button(tools(panel),'Add row',()=>append([]).focus(),'AddData')
    read=()=>Array.from(rows.rows,tr=>Array.from(tr.querySelectorAll('input'),a=>a.value.trim()))
    paste.disabled=false;view.disabled=true
   }
   function csvMode(data){
    panel.replaceChildren()
    info(panel,'Paste comma-separated or tab-separated numbers with a decimal point. The header is optional. Columns in order · '+headers.join(', '))
    const area=node(panel,'textarea')
    area.id='pjDataCsv';area.spellcheck=false
    area.setAttribute('aria-label','CSV data')
    area.value=[headers,...data].map(a=>a.join(',')).join('\n')
    read=()=>{
     const lines=area.value.split(/\r?\n/).filter(x=>x.trim()).map(line=>line.split(line.includes('\t')?'\t':',').map(x=>x.trim()))
     if(lines.length&&lines[0].join(',').toLowerCase()===headers.join(',').toLowerCase())lines.shift()
     for(let i=0;i<lines.length;i++)ensure(lines[i].length===headers.length,'Row '+(i+1)+' needs '+headers.length+' columns.')
     return lines
    }
    paste.disabled=true;view.disabled=false
   }
   const paste=button(bar,'Paste CSV',()=>{csvMode(read());panel.querySelector('textarea').select()},'PasteData')
   const view=button(bar,'Edit rows',()=>{
    const error=document.getElementById('pjDialogError')
    error.textContent=''
    try{gridMode(read())}catch(e){error.textContent=e.message}
   },'ViewData')
   if(source.length>300)csvMode(source)
   else gridMode(source)
   return ()=>{
    const values=read().map((a,i)=>a.map((v,j)=>table&&j>=4&&!v?undefined:number(v,'Row '+(i+1)+' · '+headers[j])))
    const next={...o}
    if(table){
     const data=new Map(),keys=new Set()
     for(const [T,r,E,nu,rho,Y,H] of values){
      if(!data.has(T))data.set(T,new Map())
      ensure(!data.get(T).has(r),'Duplicate temperature and rate pair.')
      ensure((Y===undefined)===(H===undefined),'Set yield and H together.')
      const p={E,nu}
      if(rho!==undefined)p.rho=rho
      if(Y!==undefined)p.plastic={yield:Y,H}
      data.get(T).set(r,p);keys.add(r)
     }
     const temperatures=[...data.keys()].sort((a,b)=>a-b),rates=[...keys].sort((a,b)=>a-b)
     ensure(values.length===temperatures.length*rates.length,'Complete every temperature and rate combination.')
     next.table={temperatures,rates,values:temperatures.map(T=>rates.map(r=>data.get(T).get(r)))}
    }else next.samples=values
    GFEMProject.engine('calibration').run(model,next)
    save(s,next)
   }
  })
 }
 return function extend(parent,{model,study:s}){
  if(s.kind==='thermal'){
   node(parent,'h3','Boundary conditions')
   const list=s.options.boundaries
   if(Array.isArray(list))for(const q of list.slice(0,6)){
    const k=Object.keys(types).find(k=>q&&own(q,k))
    if(k)node(row(parent,q.group),'span',types[k]+' · '+(Array.isArray(q[k])?'history':q[k]))
   }
   if(Array.isArray(s.options.interfaces))for(const q of s.options.interfaces.slice(0,4)){
    if(q)node(row(parent,q.from+' → '+q.to),'span',own(q,'conductance')?q.conductance+' W/(m²·K)':q.resistance+' m²·K/W')
   }
   const actions=tools(parent)
   button(actions,'Edit boundaries…',()=>boundaries(model,s),'Boundaries')
   button(actions,'Interfaces…',()=>interfaces(model,s),'Interfaces')
  }else if(s.kind==='calibration'){
   node(parent,'h3','Material data')
   button(tools(parent),own(s.options,'table')?'Edit material states…':'Edit samples…',()=>dataset(model,s),'Data')
  }
 }
}
