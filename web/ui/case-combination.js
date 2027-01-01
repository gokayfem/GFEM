function combineUI(services,parent,ctx){
 const {get,button,info,row,node,dialog,edit,status}=services
 if(ctx.study.kind!=='structural')return
 const {p,id}=get()
 const cases=p.cases.filter(c=>c.part===ctx.part.id)
 const issue=GFEMCombination.reason(ctx)||(cases.length<2?'Capture at least two load cases on this part first.':'')
 const b=button(parent,'Combine loads…',()=>{
  dialog('Combine captured loads','Create case',body=>{
   info(body,'Creates and selects an independent snapshot. Factors scale loads, moments and gravity. Matching supports and prescribed motions are copied once. Editing a source later will not update this case.')
   const name=node(row(body,'New case name'),'input')
   name.id='pjCombinationName';name.value='Combination '+(p.cases.length+1)
   const t=node(body,'table')
   t.id='pjCombinationCases'
   t.setAttribute('aria-label','Captured load cases')
   const tr=t.createTHead().insertRow()
   for(const [title,width] of [['Use','12%'],['Source','43%'],['Loads','23%'],['Factor','22%']]){
    const th=node(tr,'th',title)
    th.scope='col';th.style.width=width
   }
   const rows=t.createTBody()
   const inputs=cases.map(c=>{
    const tr=rows.insertRow(),use=node(tr.insertCell(),'input')
    use.type='checkbox';use.setAttribute('aria-label','Include case '+c.id)
    tr.insertCell().textContent=c.name+' · #'+c.id
    tr.insertCell().textContent=c.loads.length+(c.gravity?' + gravity':'')
    const f=node(tr.insertCell(),'input')
    f.type='number';f.step='any';f.value='1';f.setAttribute('aria-label','Factor for case '+c.id)
    use.checked=cases.length===2||ctx.study.loadcase===c.id
    f.disabled=!use.checked
    use.onchange=()=>{f.disabled=!use.checked}
    return {use,f,id:c.id}
   })
   info(body,'Select two or more cases. Negative factors reverse a load. Zero omits that source’s loads. The case name records the factors and source IDs.')
   return ()=>{
    if(get().p!==p||get().id!==id)throw Error('Project changed. Open the combination editor again.')
    const terms=inputs.filter(x=>x.use.checked).map(x=>({id:x.id,factor:x.f.valueAsNumber}))
    edit(d=>{GFEMCombination.add(d,id,name.value,terms)})
    status('Created a load combination snapshot. Run the study to solve it.')
   }
  })
 },'Combine')
 b.title=issue||'Create an independent weighted load case on this part.'
 b.disabled=!!issue
}
