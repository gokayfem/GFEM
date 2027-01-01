// Staged geometry and mesh replacement dialogs for the shared project.
function projectGeometry({node,button,dialog,info,row,status,edit,get,set}){

 const title=['Bodies','Cutouts','Local sizes']
 const keys=['boxes','cuts','refinements']
 const colors=['#9acbec','#e7b578','#85cbba','#c6afdf','#efaaa9','#d7cd78']
 function check(ok,msg){if(!ok)throw Error(msg)}
 function lengths(parent,id){
  const select=node(row(parent,'Length unit'),'select')
  select.id='pj'+id+'Unit'
  for(const unit of GFEMQuantity.families.length.units)select.add(new Option(unit,unit))
  const hint=info(parent,'')
  const warn=node(parent,'span')
  warn.setAttribute('role','alert')
  let unit='mm'
  function explain(){
   hint.textContent='Lengths use '+unit+'. A suffix like 1 in overrides one value. Preview and JSON use mm.'
  }
  explain()
  // Retain the exact mm values when showing rounded conversions, including locked coordinates.
  const originals=new WeakMap()
  function display(mm,to){
   return mm.map(n=>to==='mm'?n:Number(GFEMQuantity.convert(n,'length','mm',to).toPrecision(14))).join(', ')
  }
  function set(x,value,corner=false){
   const mm=Array.isArray(value)?value:[value]
   x.dataset.lengthField=corner?'corner':Array.isArray(value)?'list':'single'
   x.oninput=()=>{warn.textContent=''}
   x.value=display(mm,unit)
   originals.set(x,{text:x.value,mm})
  }
  function read(x){
   const cached=originals.get(x)
   const list=x.dataset.lengthField!=='single'
   if(cached?.text===x.value)return list?cached.mm:cached.mm[0]
   const parts=list?(x.value.trim()?x.value.split(','):[]):[x.value]
   try{
    if(x.dataset.lengthField==='corner')check(parts.length===3,'Use three comma-separated coordinates and decimal points.')
    const mm=parts.map(s=>GFEMQuantity.parse(s,'length',unit,'mm'))
    return list?mm:mm[0]
   }catch(e){throw Error(x.getAttribute('aria-label')+' · '+e.message)}
  }
  select.onchange=()=>{
   try{
    const updates=Array.from(parent.querySelectorAll('[data-length-field]'),x=>{
     const value=read(x),mm=Array.isArray(value)?value:[value]
     return {x,mm,text:display(mm,select.value)}
    })
    for(const {x,text,mm} of updates){x.value=text;originals.set(x,{text,mm})}
    unit=select.value
    explain()
    warn.textContent=''
   }catch(e){select.value=unit;warn.textContent=e.message}
  }
  return {set,read}
 }
 function field(parent,v,caption,numeric=false){
  const x=node(parent,'input')
  x.setAttribute('aria-label',caption)
  if(numeric){x.type='number';x.step='any'}
  x.value=v
  return x
 }
 function editor(parent,recipe,replace){
  const controls=node(parent,'div',null,'pjbuttons')
  const form=node(parent,'div')
  const raw=node(parent,'textarea')
  raw.id='pjmeshJSON';raw.spellcheck=false;raw.hidden=true
  raw.setAttribute('aria-label','Mesh recipe JSON')
  const toggle=button(controls,'Edit JSON',()=>{
   try{
    if(raw.hidden)raw.value=JSON.stringify(readForm(),null,2)
    else{
     const data=JSON.parse(raw.value)
     check(!data?.kind,'Select the matching Geometry type to edit a swept mesh.')
     GFEMMeshTools.create(data)
     populate(data)
    }
    raw.hidden=!raw.hidden;form.hidden=!raw.hidden
    toggle.textContent=raw.hidden?'Edit JSON':'Edit fields'
    warn.textContent=''
   }catch(e){warn.textContent=e.message}
  },'meshToggle')
  const warn=node(controls,'span')
  warn.setAttribute('role','alert')
  let readForm
  function populate(c){
   form.replaceChildren()
   const name=field(row(form,'Part name'),c.name??'Box assembly','Part name')
   name.disabled=replace
   const length=lengths(form,'mesh')
   const size=field(row(form,'Target size'),c.size,'Target size')
   length.set(size,c.size)
   size.id='pjmeshSize'
   info(form,replace?'Keep body IDs and dimensions fixed. Change size, local refinement or planes.':
    'Separate X, Y, Z with commas. Touching faces share nodes. Cutouts subtract from every body they intersect.')
   const readers={}
   keys.forEach((key,i)=>{
    node(form,'h3',title[i])
    const table=node(form,'table')
    const head=table.createTHead().insertRow()
    const columns=['Minimum · X, Y, Z','Maximum · X, Y, Z']
    if(i===0)columns.unshift('Body ID')
    if(i===2)columns.push('Size')
    if(!replace||i===2)columns.push('')
    for(const name of columns)node(head,'th',name).scope='col'
    const rows=table.createTBody()
    const options=new Map()
    function add(q){
     const r=rows.insertRow()
     const locked=replace&&i!==2
     const input=(v,label)=>{
      const x=field(r.insertCell(),v,title[i]+' '+label)
      if(label!=='ID')length.set(x,v,Array.isArray(v))
      x.disabled=locked
      return x
     }
     const id=i===0&&input(q.id,'ID'),lo=input(q.min,'minimum'),hi=input(q.max,'maximum')
     const h=i===2&&input(q.size,'size')
     options.set(r,()=>({...(id?{id:id.value.trim()}:{}),min:length.read(lo),max:length.read(hi),...(h?{size:length.read(h)}:{})}))
     if(!locked)button(r.insertCell(),'Remove',()=>{r.remove();options.delete(r)})
    }
    for(const q of c[key]||[])add(q)
    if(!replace||i===2)button(node(form,'div',null,'pjbuttons'),['Add body','Add cutout','Add refinement'][i],()=>{
     let x
     try{x=length.read(size)||5;warn.textContent=''}catch(e){warn.textContent=e.message;return}
     add({min:[0,0,0],max:[x,x,x],id:'Body'+(options.size+1),size:x/2})
    })
    readers[key]=()=>Array.from(options.values(),fn=>fn())
   })
   node(form,'h3','Sizing planes')
   info(form,'Optional comma-separated coordinates. Plane splits extend across the mesh for conformity.')
   const planes=['X','Y','Z'].map((axis,i)=>{
    const x=field(row(form,axis+' planes'),'',axis+' planes')
    length.set(x,c.planes?.[i]||[])
    return x
   })
   readForm=()=>({name:name.value.trim(),size:length.read(size),planes:planes.map(length.read),
    ...Object.fromEntries(keys.map(key=>[key,readers[key]()]))})
  }
  populate(recipe)
  return ()=>raw.hidden?readForm():JSON.parse(raw.value)
 }
 function sweepEditor(parent,c,replace){
  const plate=c.kind==='bore',label=plate?'Plate with through hole':'Cylindrical sleeve'
  node(parent,'h3',label)
  info(parent,plate?'The plate is centered on the Z axis. The hole runs from Z = 0 through the thickness. Each side has one quarter of the hoop divisions.':
   'A full turn around +Z. The radii locate polygon vertices. Start and End are the annular faces. Bore and Outside follow the walls.')
  const name=field(row(parent,'Part name'),c.name??label,plate?'Plate name':'Pipe name')
  name.disabled=replace
  const lengthsUI=lengths(parent,c.kind)
  const dimensions=plate?[['width','Width'],['height','Height'],['thickness','Thickness'],['radius','Hole radius']]:
   [['innerRadius','Inner radius'],['outerRadius','Outer radius'],['length','Length']]
  const inputs={}
  for(const [key,caption] of [...dimensions,['hoop','Hoop divisions'],['radial','Radial divisions'],['axial','Axial divisions']]){
   const count=['hoop','radial','axial'].includes(key)
   const q=field(row(parent,caption),c[key],caption,count)
   q.id='pj'+c.kind+key[0].toUpperCase()+key.slice(1)
   if(count){q.min=key==='hoop'?8:1;q.step=plate&&key==='hoop'?4:1}
   else lengthsUI.set(q,c[key])
   q.disabled=replace&&!['radial','axial'].includes(key)
   inputs[key]=q
  }
  let change
  if(replace){
   change=node(row(parent,'Allow radius and hoop changes and review assignments'),'input')
   change.type='checkbox';change.id='pjmeshGeometryEdit'
   change.onchange=()=>{
    for(const key of plate?['radius','hoop']:['innerRadius','outerRadius','hoop']){
     inputs[key].disabled=!change.checked
     if(!change.checked){
      if(key==='hoop')inputs[key].value=c[key]
      else lengthsUI.set(inputs[key],c[key])
     }
    }
    estimate()
   }
   info(parent,'Radial and axial divisions can change. Radius and hoop changes move loaded surfaces. Review transferred conditions before applying.')
  }else info(parent,plate?'Use a multiple of 4 for the hoop count, at least 8. Increasing this count improves the circular approximation.':
   'Use at least 8 hoop divisions. Increase the hoop count to reduce the gap between the flat facets and the true cylinder.')
  const stats=info(parent,'')
  function read(){
   const recipe={kind:c.kind,name:name.value.trim()}
   for(const [key,q] of Object.entries(inputs))recipe[key]=q.type==='number'?q.valueAsNumber:lengthsUI.read(q)
   return recipe
  }
  function estimate(){
   let recipe
   try{recipe=read()}catch(e){stats.textContent=e.message;return}
   const {innerRadius:a,outerRadius:b,hoop:h,radial:r,axial:z,width,height,radius,thickness,length}=recipe
   const ligament=Math.min(width,height)/2-radius
   if(![h,r,z].every(Number.isSafeInteger)||h<8||r<1||z<1||
     (plate?h%4!==0||!(ligament>0&&radius>0&&thickness>0):!(b>a&&a>0&&length>0))){
    stats.textContent='Check dimensions and division counts.';return
   }
   const n=h*(r+1)*(z+1),e=h*r*z
   stats.textContent=n+' nodes · '+e+' Hex8 cells · '+(plate?
    Number(ligament.toPrecision(5))+' mm minimum ligament.':
    Number(((b-a)/r).toPrecision(5))+' mm per radial layer · '+
    Number((b*(1-Math.cos(Math.PI/h))).toPrecision(5))+' mm maximum outer chord deviation.')+
    (n>12000||e>10000?' Reduce divisions to meet the mesh limits.':'')
  }
  parent.oninput=estimate;estimate()
  read.geometryEdit=()=>!!change?.checked
  return read
 }
 function recipeEditor(body,part){
  if(part){
   const c=part.geometry
   return c.kind?sweepEditor(body,c,true):editor(body,c,true)
  }
  const kind=node(row(body,'Geometry'),'select')
  kind.id='pjmeshKind'
  kind.add(new Option('Boxes and cutouts','boxes'))
  kind.add(new Option('Pipe / sleeve','pipe'))
  kind.add(new Option('Plate with through hole','bore'))
  const boxes=node(body,'div'),pipe=node(body,'div'),bore=node(body,'div')
  const readBoxes=editor(boxes,GFEMMeshTools.example(),false)
  const readPipe=sweepEditor(pipe,GFEMMeshTools.pipeExample(),false)
  const readBore=sweepEditor(bore,GFEMMeshTools.boreExample(),false)
  kind.onchange=()=>{
   boxes.hidden=kind.value!=='boxes'
   pipe.hidden=kind.value!=='pipe'
   bore.hidden=kind.value!=='bore'
  }
  kind.onchange()
  return ()=>{
   if(kind.value==='pipe')return readPipe()
   if(kind.value==='bore')return readBore()
   const c=readBoxes()
   check(!c?.kind,'Select the matching Geometry type before previewing a swept mesh.')
   return c
  }
 }
 function draw(parent,model){
  const top=ElementLibrary.topology(model),canvas=node(parent,'canvas')
  canvas.width=1200;canvas.height=480
  canvas.style.cssText='width:100%;display:block;background:#edf5fb'
  canvas.setAttribute('aria-label','Projected exterior mesh preview')
  const ctx=canvas.getContext('2d')
  const P=top.X.map(([x,y,z])=>[.8*x+.6*y,.3*x-.4*y-.866*z,.52*x-.693*y+.5*z])
  const [x,y]=[0,1].map(i=>P.map(p=>p[i]))
  const a=Math.min(...x),b=Math.min(...y),w=Math.max(...x)-a,h=Math.max(...y)-b
  const scale=Math.min(1140/w,430/h)
  const names=Object.keys(model.materials||{}),palette=new Map(names.map((n,i)=>[n,colors[i%colors.length]]))
  const faces=Array.from(top.bounds.values(),s=>{
   const q=s.inds.slice(0,s.nc).map(i=>P[i])
   return {q,depth:q.reduce((t,x)=>t+x[2],0)/q.length,color:palette.get(s.e.e.material)}
  })
  ctx.strokeStyle='#254661';ctx.lineWidth=1
  for(const {q,color} of faces.sort((a,b)=>a.depth-b.depth)){
   ctx.beginPath()
   for(const [x,y] of q)ctx.lineTo(600+scale*(x-a-w/2),240+scale*(y-b-h/2))
   ctx.closePath();ctx.fillStyle=color||colors[0];ctx.fill();ctx.stroke()
  }
  info(parent,'Exterior corners · '+model.nodes.length+' nodes · '+model.elements.length+' elements · '+Object.keys(model.groups).length+' boundary groups')
  const legend=node(parent,'div',null,'pjbuttons')
  for(const [name,color] of palette){
   const item=node(legend,'span',name)
   item.style.borderLeft='12px solid '+color
   item.style.paddingLeft='5px'
  }
 }
 function launch(part){
  const {p,id}=get(),changing=!!part
  if(part?.geometry)GFEMMeshTools.create(part.geometry)
  function stillCurrent(){
   check(get().p===p&&get().id===id,'Project changed. Reopen the mesh editor.')
  }
  dialog(changing?'Remesh · '+part.name:'Build Hex8 assembly','Preview mesh',body=>{
   let read,file,repair
   if(!part||part.geometry)read=recipeEditor(body,part)
   else{
    info(body,'Select a replacement solid mesh in mm. Use matching body materials and disjoint exterior group names. Existing project assignments take precedence.')
    file=node(row(body,'Elements JSON or MSH 4.1'),'input');file.type='file';file.accept='.json,.msh';file.id='pjmeshFile'
    repair=node(row(body,'Remove unused nodes · unassigned JSON only'),'input')
    repair.type='checkbox'
   }
   return async()=>{
    let model,recipe,removed=0,skipped=''
    if(read){
     recipe=read()
     model=GFEMMeshTools.create(recipe)
    }else{
     const f=file.files[0]
     check(f&&/\.(json|msh)$/i.test(f.name)&&f.size<=8*1024*1024,'Select a .json or .msh file up to 8 MiB.')
     const clean=repair.checked,msh=/\.msh$/i.test(f.name),s=await f.text()
     if(!body.isConnected)return
     check(file.files[0]===f&&clean===repair.checked,'File selection changed. Preview again.')
     check(!msh||!clean,'Unused-node removal is available for Elements JSON only.')
     model=msh?readElements(s):JSON.parse(s)
     if(msh&&model.notes)skipped=model.notes
     if(clean)({model,removed}=GFEMMeshTools.repair(model))
    }
    stillCurrent()
    const geometryEdit=read?.geometryEdit?.()
    const staged=geometryEdit?GFEMRemesh.planGeometryEdit(p,id,recipe):changing?GFEMRemesh.plan(p,id,model,recipe):null
    if(!staged)ElementLibrary.topology(model)
    return ()=>dialog(changing?'Review mesh replacement':'Review new assembly',geometryEdit?'Apply geometry change':changing?'Apply remesh':'Add to project',preview=>{
     draw(preview,model)
     if(recipe?.kind==='pipe'){
      const {innerRadius:a,outerRadius:b,length,hoop:h}=recipe
      const volume=.5*h*Math.sin(2*Math.PI/h)*(b-a)*(b+a)*length
      info(preview,'Polygonal volume '+Number(volume.toPrecision(7))+' mm³ · Start at Z = 0 · End at Z = '+length+' mm · Bore and Outside are open-ended walls.')
     }
     if(removed)info(preview,removed+' unused nodes removed.')
     if(skipped)info(preview,skipped)
     if(staged)for(const text of staged.report)info(preview,text)
     else if(recipe?.kind==='bore')info(preview,'Set the Plate material and conditions in Elements. Bore is the inner wall. Xmin, Xmax, Ymin and Ymax are the four sides. Zmin and Zmax are the bottom and top.')
     else info(preview,recipe?.kind==='pipe'?'Set the Pipe material and assign supports and loads in Elements. Pressure on Bore acts radially outward. End thrust requires a separate load.':'Bonded interfaces share nodes. Set each material and assign supports and loads in Elements before solving.')
     return ()=>{
      stillCurrent()
      if(staged)set(staged.project,id)
      else edit(d=>GFEMProject.addModel(d,model,'structural',{},recipe))
      status((changing?'Remeshed. Review all assignments before running studies.':'Assembly added. Edit materials and conditions in Elements.')+(skipped?' '+skipped:''))
     }
    })
   }
  })
 }
 return {draw,build:()=>launch(null),replace:part=>launch(part)}
}



