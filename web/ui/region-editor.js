// Draft selection never changes the solved case. Commit only after validation.
function regionEditor({panel,show,commit,make,list,label,input,cap}){
 const F=FacetSelection
 let model,top,active=false,selection=new Set(),lastPick,notice,values,create,grow,undoPick
 let previous,committed,snapshot,cellPreview,resetCells
 const number=x=>String(+x.toPrecision(8))
 function report(text,error=false){
  notice.textContent=text
  notice.classList.toggle('error',error)
 }
 function act(fn){
  try{fn()}catch(e){report(e.message,true)}
 }
 function update(ids,seed){
  const next=new Set(ids)
  const r=F.measure(top,next)
  resetCells?.()
  lastPick={ids:selection}
  selection=next
  grow.disabled=!selection.size
  grow.dataset.seed=seed||Array.from(selection).at(-1)||''
  undoPick.disabled=false
  create.disabled=!selection.size
  report(!selection.size?'No facets selected.':selection.size+' facets   ·   '+r.nodes+' nodes   ·   '+number(r.area)+' mm²')
  show()
 }
 function field(parent,id,v){
  const a=input(parent,v,()=>{})
  a.id='rg'+id
  return a
 }
 function build(){
  panel.replaceChildren()
  const btn=(parent,name,id,fn)=>{
   const b=make(parent,'button',name)
   b.id='rg'+id
   b.onclick=()=>act(fn)
   return b
  }
  if(!top.bounds.size){
   make(panel,'small','This model has no exterior facets. Assign node IDs in Conditions.')
   return
  }
  const axisym=top.cells[0].mode===3, planar=top.cells.every(c=>c.t.dim===2)
  const axes=axisym?['R','Axial']:planar?['X','Y']:['X','Y','Z']
  const enable=top.cells.some(c=>c.t.dim===2||c.t.dim===3)
  const purpose=enable?list(panel,'Region type',[['surface','Surface assignment'],['material','Material cells']],'surface',mode):null
  if(purpose)purpose.id='rgPurpose'
  const materialBox=make(panel,'div'),facets=make(panel,'div'),boundary=make(panel,'div')
  cap(facets,'Exterior selection')
  make(facets,'small','Click to toggle facets. Drag to orbit. Gold marks the unsaved draft. Save excludes drafts. Create or clear the region before switching editors.')
  notice=make(panel,'div','','regionNotice')
  panel.insertBefore(notice,facets)
  notice.setAttribute('role','status')
  const controls=p=>make(p,'div','','ehoriz')
  const row=controls(facets)
  grow=btn(row,'Grow patch','Grow',()=>update([...selection,...F.grow(top,grow.dataset.seed,angle.valueAsNumber)],grow.dataset.seed))
  grow.title='Extend from the last selected facet through neighboring facets'
  undoPick=btn(row,'Undo pick','Undo',()=>{update(lastPick.ids);lastPick=null;undoPick.disabled=true})
  btn(row,'Clear','Clear',()=>update([]))
  const angle=field(label(facets,'Adjacent angle · °'),'Angle',20)
  make(facets,'small','Grow uses adjacent corner normals in the same named material. It can wrap around a bore. Review the draft on both sides.')
  cap(facets,'Select by plane')
  const axis=list(facets,'Normal axis',axes.map((a,i)=>[String(i),a]),'0',reset)
  axis.id='rgAxis'
  const at=field(label(facets,'Coordinate · mm'),'At',0)
  const tol=field(label(facets,'Tolerance · mm'),'Tol',0)
  let lo,hi
  function reset(){
   const a=top.X.map(x=>x[+axis.value])
   lo=Math.min(...a);hi=Math.max(...a)
   at.value=lo;tol.value=number((hi-lo)*1e-8)
  }
  reset()
  const actions=controls(facets)
  function plane(x){
   const i=F.plane(top,+axis.value,x,tol.valueAsNumber)
   if(!i.length)throw Error('No full facets lie on this plane. Draft unchanged.')
   at.value=x;update([...selection,...i],i.at(-1))
  }
  btn(actions,'Add min','Min',()=>plane(lo))
  btn(actions,'Add max','Max',()=>plane(hi))
  btn(actions,'Add plane','Plane',()=>plane(at.valueAsNumber))
  const groups=Object.keys(model.groups||{})
  if(groups.length){
   list(facets,'Add from region',[['','Choose…'],...groups.map(x=>[x,x])],'',v=>{
    if(v)act(()=>update([...selection,...model.groups[v].map(F.key)]))
    panel.querySelector('#rgCopy').value=''
   }).id='rgCopy'
  }
  cap(boundary,'Create named region')
  const name=make(label(boundary,'Name'),'input')
  name.id='rgName';name.maxLength=80;name.placeholder='e.g. Loaded rim'
  const choices=[['','Group only'],['fix','Displacement · mm']]
  if(!model.modal)choices.push(['force','Total force · N'],['pressure','Pressure · MPa'],['traction','Traction · MPa'])
  const assign=list(boundary,'Assignment',choices,'',inputs);assign.id='rgKind'
  const data=make(boundary,'div')
  function inputs(){
   data.replaceChildren()
   values=[]
   const k=assign.value
   if(!k)return
   if(k==='pressure'){
    values.push(field(label(data,'Inward · MPa'),'0',1))
    return
   }
   const r=controls(data)
   for(const [i,axis] of axes.entries()){
    const a=field(make(r,'label',axis),String(i),0)
    if(k==='fix')a.placeholder='Free'
    values.push(a)
   }
   make(data,'small',k==='fix'?'Zero fixes a translation. Leave a field blank for free motion. Rotations stay free.':k==='force'?'Total across the selected area at input amplitude.':'Uniform force per unit area.')
  }
  inputs()
  const bar=controls(boundary)
  create=btn(bar,'Create region','Create',()=>{
   const k=assign.value
   const v=values.map(a=>k==='fix'&&a.value===''&&!a.validity.badInput?null:a.valueAsNumber)
   if(k&&k!=='fix'&&v.every(x=>x===0))throw Error('Enter a nonzero load.')
   const action=!k?null:k==='fix'?{values:v}:k==='pressure'?{kind:k,value:v[0]}:{kind:k,vector:v}
   const next=F.create(model,selection,name.value.trim(),action)
   previous=structuredClone(model);committed=next;snapshot=JSON.stringify(next)
   commit(next,action,'Created '+name.value.trim()+'. Select Solve to update results.')
  })
  if(previous&&model===committed&&snapshot===JSON.stringify(model)){
   btn(controls(panel),'Undo creation','Revert',()=>{
    if(model!==committed||snapshot!==JSON.stringify(model))throw Error('Case changed since creation.')
    commit(previous,null,'Region creation undone. Select Solve to update results.')
   })
  }
  make(boundary,'small',axisym?'Area uses the full circumference. R describes local radial loading.':planar?'Area includes each edge’s model thickness.':'Surface area uses the load quadrature rule.')
  materialBox.hidden=true
  resetCells=null
  let method
  function mode(){
   const cells=purpose.value==='material'
   if(selection.size&&cells)method.value='owners'
   materialBox.hidden=!cells
   boundary.hidden=cells
   configure()
  }
  let controlsBox,numbers,source,coord,low,high,commitButton
  function configure(){
   if(!method)return
   const kind=method.value
   const owners=kind==='owners'
   if(selection.size&&!owners&&purpose.value==='material'){
    method.value='owners';report('Clear the selected facets before changing the cell selection method.',true);return
   }
   resetCells()
   facets.hidden=purpose.value==='material'&&!owners
   controlsBox.replaceChildren()
   if(kind==='ids'){
    numbers=make(label(controlsBox,'Element IDs · from 1'),'input')
    numbers.id='rgCellIDs';numbers.placeholder='1, 3-5, 12'
   }else if(kind==='material'){
    const names=[...new Set(top.cells.map(c=>c.e.material??null))]
    source=list(controlsBox,'Current material',names.map((v,i)=>[i,v??'Base properties']),'0',()=>{})
    source.id='rgCellSource';source.names=names
   }else if(kind==='interval'){
    coord=list(controlsBox,'Axis',axes.map((a,i)=>[i,a]),'0',range);coord.id='rgCellAxis'
    low=field(label(controlsBox,'Minimum · mm'),'CellMin',0)
    high=field(label(controlsBox,'Maximum · mm'),'CellMax',0)
    function range(){
     const points=top.X.map(p=>p[+coord.value])
     low.value=Math.min(...points);high.value=Math.max(...points)
    }
    range()
    make(controlsBox,'small','Includes both limits. Uses the arithmetic mean of each cell’s corner coordinates.')
   }else make(controlsBox,'small','Select exterior facets below. Each adjacent cell is included once.')
   report(selection.size?selection.size+' facets selected.':'No draft selected.')
   show()
  }
  if(enable){
   cap(materialBox,'Create material region')
   method=list(materialBox,'Select cells by',[['ids','Element numbers'],['interval','Corner mean'],['material','Current material'],['owners','Facet owners']],'ids',configure)
   method.id='rgCellMethod'
   controlsBox=make(materialBox,'div')
   const title=make(label(materialBox,'New material'),'input')
   title.id='rgCellName';title.placeholder='e.g. Insert';title.maxLength=80
   function rule(){
    if(method.value==='ids')return {kind:'ids',text:numbers.value}
    if(method.value==='material')return {kind:'material',name:source.names[+source.value]}
    if(method.value==='interval')return {kind:'interval',axis:+coord.value,lo:low.valueAsNumber,hi:high.valueAsNumber}
    return {kind:'owners',facets:[...selection]}
   }
   const actions=controls(materialBox)
   btn(actions,'Preview cells','CellPreview',()=>{
    const r=F.materialCells(top,rule())
    cellPreview=r.faces
    commitButton.disabled=false
    report(r.ids.size+' of '+top.cells.length+' cells · '+(r.source??'Base properties')+' · '+r.faces.size+' exterior facets highlighted.')
    show()
   })
   resetCells=()=>{cellPreview=null;commitButton.disabled=true}
   controlsBox.oninput=controlsBox.onchange=()=>{
    if(cellPreview){resetCells();report('Selection changed. Preview cells again.');show()}
   }
   btn(actions,'Clear draft','CellClear',()=>update([]))
   commitButton=btn(actions,'Create material','CellCreate',()=>{
    const name=title.value.trim()
    const next=F.splitMaterial(model,rule(),name)
    previous=structuredClone(model);committed=next;snapshot=JSON.stringify(next)
    commit(next,{material:name},'Created '+name+'. Assign a material card or edit properties, then solve.')
   })
   commitButton.disabled=true
   make(materialBox,'small','Copies the source properties to an independent material. Load and support groups stay unchanged. Interior cells may have no visible facets.')
  }
  undoPick.disabled=grow.disabled=create.disabled=true
  report('No facets selected.')
 }
 return {
  pending(){return active&&(selection.size>0||!!cellPreview)},
  sync(m,t,on){
   if(m!==model){
    if(m!==committed)previous=committed=snapshot=null
    model=m;selection=new Set();cellPreview=null;lastPick=null;active=false
   }
   top=t
   if(on&&!active){active=true;selection=new Set();cellPreview=null;lastPick=null;build()}
   if(!on)active=false
   return on?(cellPreview??selection):null
  },
  pick(inds){
   if(!active)return false
   if(!top.bounds.size)return true
  if(panel.querySelector('#rgPurpose')?.value==='material'&&panel.querySelector('#rgCellMethod').value!=='owners'){
   report('Choose Facet owners to select cells by clicking.',true);return true
  }
   act(()=>{
    if(!inds)throw Error('Click an exterior face or a planar boundary edge.')
    const id=F.key(inds),next=new Set(selection)
    if(next.has(id))next.delete(id)
    else next.add(id)
    update(next,next.has(id)?id:null)
   })
   return true
  }
 }
}


