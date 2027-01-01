function projectLoads({node,button,dialog,info,row,edit,status,get},actions,{study,model,part},initial){
 if(study.kind!=='structural')return
 const eligible=q=>['force','remote','traction','pressure','nodal'].includes(q.kind)
 if(!model.loads.some(eligible))return
 button(actions,'Edit load values…',()=>{
  const source=study.loadcase==null?'Part defaults':GFEMProject.lookup(get().p.cases,study.loadcase).name
  dialog('Edit load values','Apply changes',body=>{
   info(body,source+' · Changes affect all studies using these loads. Run affected studies again to update results.')
   const select=node(row(body,'Load'),'select')
   select.id='pjLoadIndex'
   model.loads.forEach((q,i)=>{
    if(eligible(q))select.add(new Option((i+1)+' · '+q.kind+' · '+(q.group??'node list'),i))
   })
   const U=GFEMMeasure
   info(body,'Choose a unit or type it with the value, such as 0.8 kN or 15 psi. An explicit unit applies to that entry.')
   const forms=new Map()
   let timer
   let active
   function commonDofs(ids){
    if(!active){
     active=new Uint8Array(model.nodes.length)
     for(const e of model.elements){
      const t=ElementLibrary.types[e.type]
      const mask=t.dofs?t.dofs.reduce((bits,d)=>bits|(1<<d),0):(1<<t.dim)-1
      for(const id of e.nodes)active[id]|=mask
     }
    }
    let mask=63
    for(const id of ids)mask&=active[id]
    return mask
   }
   function preview(i){
    const form=forms.get(i),v=form.fields.map(f=>{try{return U.read(f)}catch{return NaN}})
    const q={...model.loads[i]}
    if(!form.scalar){
     const valid=v.every(Number.isFinite),mag=Math.hypot(...v.slice(0,3))
     q.vector=valid?v:[0,0,0]
     const u=form.main.unit,src=U.base(form.dimension)
     form.magnitude.previousElementSibling.textContent=form.magLabel.replace(' · '+src,' · '+u)
     form.magnitude.textContent='—'
     if(valid&&Number.isFinite(mag)){
      try{form.magnitude.textContent=U.format(GFEMQuantity.convert(mag,form.dimension,src,u))}catch{}
     }
    }
    body.previewLoad(q)
   }
   function show(i){
    for(const form of forms.values())form.box.hidden=true
    select.value=i
    if(forms.has(i)){forms.get(i).box.hidden=false;preview(i);return}
    const q=model.loads[i],box=node(body,'div'),scalar=q.kind==='pressure'
    const nodal=q.kind==='nodal',ids=nodal&&new Set(q.nodes??model.groups[q.group].flat())
    const mask=nodal?commonDofs(ids):63
    const values=scalar?[q.value]:Array.from({length:nodal&&q.vector.length>3?6:3},(_,j)=>q.vector[j]??0)
    if(nodal)info(box,'Selected nodes · '+ids.size+'. Each receives the full value once. Only components active at every selected node can be nonzero.')
    node(box,'h3',scalar?'Normal pressure':q.kind==='force'?'Total force · global components':
     q.kind==='traction'?'Traction · global components':q.kind==='remote'?'Remote force · global components':'Components per node')
    const dimension=scalar||q.kind==='traction'?'stress':'force'
    const main=U.group(box,dimension,scalar?'Pressure unit':q.kind==='traction'?'Traction unit':'Force unit')
    let moments
    const fields=values.map((v,j)=>{
     if(j===3)moments=U.group(box,'moment','Moment unit')
     const label=scalar?'Pressure · MPa':j>=3?'Moment '+'XYZ'[j-3]+' · N·mm per node':
      (q.kind==='traction'?'Traction ':'Force ')+'XYZ'[j]+(q.kind==='traction'?' · MPa':nodal?' · N per node':' · N')
     const input=node(row(box,label),'input')
     input.type='number';input.step='any';input.value=v;input.required=true
     input.disabled=!(mask&(1<<j))&&v===0
     ;(j<3?main:moments).attach(input)
     return input
    })
    const magnitude=scalar?null:node(row(box,
      (q.kind==='traction'?(q.linear?'Base magnitude':'Magnitude')+' · MPa':nodal?'Force magnitude · N per node':'Force magnitude · N')),'span')
    if(scalar)info(box,'Positive pressure acts inward on the boundary.')
    if(q.linear)info(box,'The existing spatial multiplier still applies.')
    if(q.kind==='remote')info(box,'The application point and applied moment stay unchanged.')
    forms.set(i,{box,values,fields,scalar,mask,magnitude,main,dimension,magLabel:magnitude?.previousElementSibling.textContent})
    box.oninput=()=>{
     clearTimeout(timer)
     timer=setTimeout(()=>{if(box.isConnected&&!box.hidden)preview(i)},120)
    }
    box.onchange=()=>{clearTimeout(timer);preview(i)}
    preview(i)
   }
   if(initial!=null)select.value=initial
   select.onchange=()=>show(+select.value)
   select.onchange()
   return ()=>{
    const loads=model.loads.slice()
    let changed=0
    for(const [i,{values,fields,scalar,mask}] of forms){
     const next=fields.map((input,j)=>{
      let x
      try{x=U.read(input)}catch(e){show(i);input.focus();throw e}
      if(!Number.isFinite(x)){
       show(i);input.focus()
       throw Error('Enter a finite number for each load value.')
      }
      if(!(mask&(1<<j))&&x!==0){
       show(i);input.focus()
       throw Error('Set inactive components to zero.')
      }
      return x
     })
     if(next.every((v,j)=>v===values[j]))continue
     if(loads[i].kind==='nodal'){
      while(next.length>loads[i].vector.length&&next.at(-1)===0)next.pop()
     }
     loads[i]=scalar?{...loads[i],value:next[0]}:{...loads[i],vector:next}
     changed++
    }
    if(!changed)return status('Load values unchanged.')
    edit(d=>{
     if(study.loadcase!=null){
      const i=d.cases.findIndex(c=>c.id===study.loadcase)
      d.cases[i]={...d.cases[i],loads}
     }else GFEMProject.lookup(d.parts,part.id).model={...model,loads}
    })
    status('Updated '+changed+(changed===1?' load':' loads')+' in '+source+'. Run the study to refresh results.')
   }
  })
 },'editLoads')
}
