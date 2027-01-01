// All tree targets refer to the active immutable project snapshot.
function projectOutline(services){
 const {node,button,kv,measured,info,safe,selectObject,selectStudy,chooseField,toElements}=services
 const el=id=>document.getElementById('pj'+id),list=el('tasks'),filter=el('filter')
 const closed=new Map(),items=new Map()
 const names={force:'Force',pressure:'Pressure',traction:'Traction',nodal:'Nodal load',remote:'Remote load'}
 const fieldsIcon={t:'temp',fluidP:'pressure',vm:'stress',u:'def'}
 let args,activeId,selected
 function clear(){list.replaceChildren();closed.clear();items.clear();args=null;filter.value=''}
 function entry(parent,key,label,glyph,click,hint){
  const b=button(parent,'',click)
  b.dataset.item=key;b.title=label
  b.insertAdjacentHTML('afterbegin',icon(glyph,16))
  node(b,'span',label)
  if(hint)node(b,'small',hint)
  items.set(key,b)
  return b
 }
 function branch(parent,key,label,glyph,expanded,click,hint){
  const line=node(parent,'div',null,'olBranch')
  const fold=button(line,'',()=>expand(children.hidden))
  fold.className='olArrow'
  const b=entry(line,key,label,glyph,click||(()=>fold.click()),hint)
  const children=node(parent,'div',null,'olChildren')
  const stateKey=key+' / '+activeId
  function expand(show,save=true){
   fold.setAttribute('aria-label',(show?'Collapse ':'Expand ')+label)
   fold.setAttribute('aria-expanded',show)
   children.hidden=!show
   if(save)closed.set(stateKey,!show)
  }
  expand(filter.value.trim()?true:! (closed.get(stateKey)??!expanded),false)
  return {b,children,expand}
 }
 function select(o,tab,field){
  const prev=selected
  selected=o?.key??(tab==='results'&&field!=='bc'?'field:'+field:'study:'+activeId)
  if(selected===prev&&items.get(selected)?.classList.contains('chosenObject'))return
  list.querySelector('.chosenObject')?.classList.remove('chosenObject')
  const b=items.get(selected)
  if(b){b.classList.add('chosenObject')
   if(o&&!queryActive())for(let e=b.parentElement;e!==list;e=e.parentElement){
    if(e.hidden&&e.classList.contains('olChildren'))e.previousElementSibling.querySelector('.olArrow').click()
   }
   if(!filter.value&&list.clientHeight&&b.offsetParent){
    const d=b.getBoundingClientRect(),t=list.getBoundingClientRect()
    if(d.bottom>t.bottom)list.scrollTop+=d.bottom-t.bottom
    if(d.top<t.top)list.scrollTop-=t.top-d.top
   }
  }
 }
 function assignmentScope(m,q,isLoad){
  const rows=q.nodes?[]:m.groups[q.group]
  const ids=new Set(q.nodes||rows.flat()),s=new Set()
  for(const face of rows)if(face.length>=2)s.add(FacetSelection.key(face))
  s.nodes=ids;s.name=q.group||'Node selection';s.nodal=!s.size||q.kind==='nodal';s.load=isLoad?q:null
  return s
 }
 function render(state){
  const focus=document.activeElement?.dataset?.item
  args=state
  const {p,id,fields,cache}=state,P=GFEMProject,ctx=P.resolve(p,id),m=ctx.model
  if(id!==activeId){filter.value='';activeId=id;closed.clear()}
  list.replaceChildren();items.clear()
  const query=filter.value.trim().toLowerCase()
  const match=s=>s.toLowerCase().includes(query)
  let matches=0
  function leaf(parent,key,label,glyph,value,scopeFn,hint){
   if(!match(label))return
   matches++
   entry(parent,key,label,glyph,()=>{
    selectObject({key,label,value,scope:scopeFn?.()})
   },hint)
  }
  function collection(parent,key,label,glyph,rows,draw){
   if(!rows.length)return
   const tree=branch(parent,key,label,glyph,false,null,''+rows.length)
   const chunk=start=>{
    let drawn=0
    for(let j=start;j<rows.length;j++){
     const n=matches
     draw(tree.children,rows[j],j)
     if(matches!==n&&++drawn===80&&j+1<rows.length){
      const next=button(tree.children,'Show more…',()=>{next.remove();chunk(j+1)})
      return
     }
    }
   }
   chunk(0)
   if(query&&!tree.children.firstChild){tree.b.parentElement.hidden=true;tree.children.hidden=true}
  }
  const scope=(q,isLoad)=>assignmentScope(m,q,isLoad)
  for(const part of p.parts){
   const active=ctx.part===part
   const tree=branch(list,'part:'+part.id,part.name,'geo',true,active?()=>selectObject({key:'part:'+part.id,label:part.name}):null)
   const body=tree.children
   if(active){
    leaf(body,'mesh','Mesh','mesh',null,null,m.elements.length.toLocaleString('en-US')+' elements')
    const mats=Object.keys(m.materials||{})
    if(m.props||!mats.length)leaf(body,'default','Material defaults','mat',m.props||{})
    const mat=(target,k)=>leaf(target,'material:'+k,k,'mat',m.materials[k])
    if(mats.length===1)mat(body,mats[0])
    else collection(body,'materials','Materials','mat',mats,mat)
    collection(body,'regions','Named selections','select',Object.keys(m.groups||{}),
      (t,k)=>leaf(t,'region:'+k,k,'edges',null,()=>scope({group:k})))
   }
   for(const s of p.studies.filter(x=>x.part===part.id)){
    const r=cache.get(s.id)?.result
    const hint=!r?'Not run':r.summary.paused?'Paused':(r.summary.converged===false||r.summary['Boundary envelope excursion · K']>1e-8||r.warning)?'Review':'Computed'
    const key='study:'+s.id,here=s.id===id
    if(!here&&!match(part.name)&&!match(s.name))continue
    matches+=Number(match(part.name)||match(s.name))
    const activate=()=>selectStudy(s.id)
    const st=here?branch(body,key,s.name,'study',true,()=>el('details').click(),hint):null
    const b=st?.b||entry(body,key,s.name,'study',activate,hint)
    b.dataset.study=s.id;b.dataset.state=hint;b.setAttribute('aria-current',here)
    if(!here)continue
    function assignments(kind,rows){
     const support=kind==='support'
     const add=(t,q,j)=>{
      const label=(support?'Support':names[q.kind])+' · '+(q.group??q.nodes.length+' nodes')
      leaf(t,kind+':'+j,label,support?'bc':q.kind==='nodal'?'force':q.kind,q,()=>scope(q,!support))
     }
     if(rows.length<=4)rows.forEach((q,j)=>add(st.children,q,j))
     else collection(st.children,'set-'+kind,support?'Supports':'Loads',support?'bc':'force',rows,add)
    }
    if(s.kind==='structural'){
     assignments('support',m.supports)
     assignments('load',m.loads)
     if(m.gravity)leaf(st.children,'gravity','Gravity','gravity',m.gravity)
    }
    if(r){
     const output=branch(st.children,'solution','Solution','results',true,()=>el('results').click())
     for(const [k,name] of fields)if(k!=='bc'&&match(name)){
      matches++
      entry(output.children,'field:'+k,name,fieldsIcon[k],()=>chooseField(k))
     }
    }
   }
   if(!body.childElementCount&&query&&!match(part.name))tree.b.parentElement.hidden=true
  }
  if(focus)items.get(focus)?.focus({preventScroll:true})
  if(query&&!matches)info(list,'No matching items in the outline.')
 }
 function atFace(labels,i){
  const {p,id}=args,ctx=GFEMProject.resolve(p,id),m=ctx.model
  const found=[]
  function link(kind,q,index,name){
   found.push({key:kind+':'+index,label:name,value:q,
     activate(){filter.value='';selectObject({...this,scope:assignmentScope(m,q,kind==='load')})}})
  }
  if(ctx.study.kind==='structural'){
   for(const [j,q] of m.loads.entries())if(labels.includes(q.group))link('load',q,j,names[q.kind]+' · '+q.group)
   for(const [j,q] of m.supports.entries())if(labels.includes(q.group))link('support',q,j,'Support · '+q.group)
  }
  if(!found.length)for(const group of labels)link('region',{group},group,group)
  if(found.length===1)found[0].activate()
  else selectObject({key:'pick',value:found,label:'Element '+(i+1)+' · Select an assignment or region'})
 }
 function inspect(panel,o,ctx){
  const m=ctx.model,[kind,index]=o.key.split(':'),v=o.value
  node(panel,'h3',o.label)
  function group(){return node(panel,'div',null,'pjbuttons')}
  function vector(name,a){if(GFEMMeasure.dimension(name))return measured(panel,name,a)
   kv(panel,name,a.map(x=>x===null?'Free':x).join(' / '))}
  if(kind==='pick'){
   const choices=group()
   for(const choice of v)button(choices,choice.label,()=>choice.activate())
  }else if(o.scope){
   kv(panel,'Scope',o.scope.name);kv(panel,'Unique nodes',o.scope.nodes.size)
   if(o.scope.size)kv(panel,'Entity sets',o.scope.size)
   if(kind==='load'){
    if(v.kind==='pressure')measured(panel,'Pressure · MPa',v.value)
    if(v.vector&&v.kind!=='pressure')vector(v.kind==='traction'?'X, Y, Z · MPa':'X, Y, Z · N',v.vector.slice(0,3))
    if(v.kind==='nodal')info(panel,'Full load on each node. Node numbers in the viewport start at 1.')
    if(v.vector?.length>3)vector('Moments · N·mm',v.vector.slice(3))
    if(v.moment)vector('Moment · N·mm',v.moment)
    if(v.point)vector('Point · mm',v.point)
    if(v.linear)vector('Spatial multiplier',v.linear)
    projectLoads(services,group(),ctx,+index)
   }else if(kind==='support'){
    kv(panel,'Axes',v.basis?'Local':'Global')
    vector('Translation · mm',v.values.slice(0,3))
    if(v.values.length>3)vector('Rotation · rad',v.values.slice(3))
    button(group(),'Edit support…',()=>projectSupport(services,ctx,+index),'editSupport')
   }
   info(panel,'Selection markers may show through the part. Arrows indicate direction only.')
  }else if(kind==='mesh'||kind==='part'){
   kv(panel,'Nodes',m.nodes.length);kv(panel,'Elements',m.elements.length)
   const counts=new Map()
   for(const e of m.elements)counts.set(e.type,(counts.get(e.type)||0)+1)
   for(const [type,count] of counts)kv(panel,type,count)
   button(group(),'Toggle mesh',()=>el('wire').click())
  }else if(kind==='gravity')vector('X, Y, Z · mm/s²',v)
  else{
   const labels={E:'Young’s modulus · MPa',nu:'Poisson’s ratio',rho:'Density · t/mm³'}
   const props={...m.props,...v}
   for(const [k,x] of Object.entries(props))measured(panel,labels[k]||k,typeof x==='object'?JSON.stringify(x):x)
   info(panel,'These are model properties. Individual elements and linked calibration may override them.')
  }
  const actions=group()
  button(actions,'‹ Study setup',()=>el('details').click())
  button(actions,'Edit in Elements',toElements,'edit')
  panel.scrollTop=0
 }
 function queryActive(){return filter.value.trim().length>0}
 // Reading the outline by keyboard should not change the model or trigger
 // analysis. Move focus first, then use Enter to inspect a row.
 list.onkeydown=e=>{
  const b=e.target.closest('[data-item]')
  if(!b||e.altKey||e.ctrlKey||e.metaKey)return
  const rows=[...list.querySelectorAll('[data-item]')].filter(q=>q.getClientRects().length)
  const n=rows.indexOf(b)
  const idx={Home:0,End:rows.length-1,ArrowUp:n-1,ArrowDown:n+1}[e.key]
  if(idx!=null){e.preventDefault();rows[idx]?.focus();return}
  if(!['ArrowRight','ArrowLeft'].includes(e.key))return
  e.preventDefault()
  const expand=e.key==='ArrowRight'
  const fold=b.closest('.olBranch')?.querySelector('.olArrow')
  if(fold&&(fold.getAttribute('aria-expanded')==='false')===expand)fold.click()
  else if(expand&&fold)rows[n+1]?.focus()
  else if(!expand)b.closest('.olChildren')?.previousElementSibling.querySelector('[data-item]').focus()
 }
 function update(){if(args){render(args);select(args.inspection,args.tab,el('field').value)}}
 el('filterBtn').onclick=()=>{
  filter.hidden=!filter.hidden;el('filterBtn').setAttribute('aria-expanded',!filter.hidden)
  if(!filter.hidden)filter.focus()
  else{filter.value='';update()}
 }
 filter.oninput=update
 filter.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();el('filterBtn').click();el('filterBtn').focus()}}
 el('fold').onclick=()=>{
  const first=[...list.querySelectorAll(':scope > .olBranch > .olArrow')]
  const collapse=first.some(b=>b.getAttribute('aria-expanded')==='true')
  for(const b of first)if((b.getAttribute('aria-expanded')==='true')===collapse)b.click()
  const caption=collapse?'Expand branches':'Collapse branches'
  el('fold').title=caption;el('fold').setAttribute('aria-label',caption)
 }
 return {inspect,render,select,clear,assignmentScope,atFace}
}
