;(()=>{
'use strict'
function el(tag,cls='',text=''){
 const node=document.createElement(tag)
 node.className=cls
 node.textContent=text
 return node
}
const label=key=>key.charAt(0).toUpperCase()+key.slice(1)
const title=o=>o.recipe.name||label(o.recipe.kind)
const transforms=[['position','Position','mm',0],['rotation','Rotation','°',0],['scale','Scale','',1]]

function remove(scene,obj){
 const {objects,active}=scene
 objects.splice(active,1)
 for(const child of objects){
  if(child.parent===active)child.parent=obj.parent??null
  if(child.parent>active)child.parent--
 }
 scene.active=Math.min(active,objects.length-1)
}

function append(scene,obj,mesh,key){
 const copy=!key
 const item=copy?structuredClone(obj):{recipe:structuredClone(GFEMGeometryExamples[key])}
 const base=copy?title(obj).slice(0,106)+' copy':label(key)
 let name=base,n=2
 while(scene.objects.some(o=>title(o)===name))name=base+' '+n++
 item.recipe.name=name
 item.hidden=false
 // Place the new bounds beyond the current right edge, in world coordinates.
 const range=copy&&mesh.ranges?.[scene.active]
 const vertices=range?mesh.vertices.slice(range.start,range.start+range.count):GFEMGeometry.build(item.recipe).vertices
 const right=mesh.vertices.reduce((x,p)=>Math.max(x,p[0]),-Infinity)
 const left=vertices.reduce((x,p)=>Math.min(x,p[0]),Infinity)
 const width=vertices.reduce((x,p)=>Math.max(x,p[0]),-Infinity)-left
 const point=copy&&range?GFEMScene.toWorld(scene,scene.active,[0,0,0]):[0,0,0]
 point[0]+=right-left+Math.max(1,width*.1)
 item.position=item.parent==null?point:GFEMScene.toLocal(scene,item.parent,point)
 scene.active=scene.objects.push(item)-1
}

function panel(host,api){
 const root=el('div','gs-objects'),bar=el('div','gs-object-bar'),list=el('div','gs-object-list')
 function run(action){
  try{api.guard();action()}
  catch(e){refresh();api.status(e.message,true)}
 }
 function change(edit,keep=true){
  run(()=>{
   const {scene,mesh}=api.read(),draft=structuredClone(scene)
   edit(draft,draft.objects[draft.active??0],mesh)
   api.commit(draft,keep)
  })
 }
 function button(text,id,action){
  const b=el('button','',text)
  b.type='button'
  if(id){
   b.id='gs'+id
   b.title=text
   b.setAttribute('aria-label',text)
   b.innerHTML=commandIcon(id==='Duplicate'?'copy':'trash',16)
  }
  b.onclick=action
  return b
 }
 function field(text,control){
  const line=el('label','gs-object-field',text)
  line.append(control);root.append(line)
 }
 const add=el('select'),duplicate=button('Duplicate','Duplicate',()=>change(append,false))
 const del=button('Delete','Delete',()=>{
  const {scene}=api.read()
  if(scene.objects.some(o=>o.parent===scene.active)&&
     !confirm('Delete this parent? Its children will keep their local transforms and may move. Undo restores their positions.'))return
  change(remove)
 })
 add.id='gsAddObject'
 add.setAttribute('aria-label','Add object')
 add.add(new Option('+ Add',''))
 for(const [key,r] of Object.entries(GFEMGeometryExamples)){
  if(key!=='bird'&&!['bezier','spline','scene'].includes(r.kind))add.add(new Option(label(key),key))
 }
 add.onchange=()=>{
  const key=add.value
  add.value=''
  if(key)change((s,o,m)=>append(s,o,m,key),false)
 }
 bar.append(add,duplicate,del)
 const heading=el('strong')
 const search=el('input','gs-object-search'),empty=el('small','','No matching objects')
 search.type='search';search.placeholder='Find by name or shape'
 search.setAttribute('aria-label','Find object')
 function filter(){
  const query=search.value.toLowerCase().trim()
  let count=0
  for(const row of list.children){
   row.hidden=!row.firstChild.title.toLowerCase().includes(query)
   if(!row.hidden)count++
  }
  empty.hidden=count!==0
  list.hidden=count===0
 }
 search.oninput=filter
 root.append(heading,bar,search,list,empty)
 const name=el('input'),parent=el('select')
 name.id='gsObjectName';name.maxLength=120
 name.onchange=()=>change((s,o)=>{o.recipe.name=name.value.trim()})
 parent.id='gsParent'
 parent.title='Changing parent keeps local coordinates, which may move this object.'
 parent.onchange=()=>change((s,o)=>{o.parent=parent.value===''?null:Number(parent.value)})
 field('Name',name);field('Parent',parent)
 const grid=el('div','gs-object-grid')
 grid.append(el('span','','Local'),...['X','Y','Z'].map(a=>el('b','',a)))
 const fields=[]
 for(const [key,text,unit,fallback] of transforms){
  grid.append(el('span','',text+' '+unit))
  for(const [i,axis] of ['X','Y','Z'].entries()){
   const input=el('input')
   input.type='number';input.step='any'
   input.setAttribute('aria-label',text+' '+axis)
   input.onchange=()=>change((s,o)=>{
    if(!Number.isFinite(input.valueAsNumber))throw Error('Enter a finite number.')
    o[key]??=Array(3).fill(fallback)
    o[key][i]=input.valueAsNumber
   })
   fields.push(o=>{input.value=o[key]?.[i]??fallback})
   grid.append(input)
  }
 }
 root.append(grid)
 host.replaceChildren(root)
 let lastActive
 function refresh(){
  const {scene,locked,mesh}=api.read(),{objects,active=0}=scene,obj=objects[active]
  const scroll=list.scrollTop
  heading.textContent='Objects · '+objects.length
  list.replaceChildren()
  parent.replaceChildren(new Option('None',''))
  function branch(index,depth,hidden,descendant){
   const o=objects[index],selected=index===active
   const row=el('div','gs-object-row')
   row.style.paddingLeft=Math.min(depth,8)*12+'px'
   row.classList.toggle('gs-active',selected)
   row.classList.toggle('gs-muted',hidden||!!o.hidden)
   const select=button(title(o),'',()=>run(()=>api.select(index)))
   select.ondblclick=()=>{if(!api.read().solo)document.getElementById('geoSolo').click()}
   select.setAttribute('aria-pressed',String(selected))
   select.title=title(o)+' · '+label(o.recipe.kind)
   select.style.setProperty('--gs-color',o.material?.color||'#398db5')
   const toggle=button(o.hidden?'Show':'Hide','',()=>change(s=>{s.objects[index].hidden=!o.hidden}))
   toggle.setAttribute('aria-label',toggle.textContent+' '+title(o))
   toggle.title=toggle.getAttribute('aria-label')
   toggle.innerHTML=commandIcon(o.hidden?'off':'eye',16)
   toggle.disabled=hidden||objects.length===1
   if(hidden)toggle.title='Hidden by parent'
   row.append(select,toggle);list.append(row)
   if(!selected&&!descendant)parent.add(new Option(title(o),String(index)))
   objects.forEach((child,i)=>{
    if(child.parent===index)branch(i,depth+1,hidden||o.hidden,descendant||selected)
   })
  }
  objects.forEach((o,i)=>{if(o.parent==null)branch(i,0,false,false)})
  if(objects.length<5||active!==lastActive&&!list.querySelector('.gs-active button').title.toLowerCase().includes(search.value.trim().toLowerCase()))search.value=''
  search.hidden=objects.length<5
  filter()
  list.scrollTop=scroll
  if(active!==lastActive){
   const row=list.querySelector('.gs-active')
   const offset=row.getBoundingClientRect().top-list.getBoundingClientRect().top-list.clientTop
   if(offset<0)list.scrollTop+=offset
   else if(offset+row.offsetHeight>list.clientHeight)list.scrollTop+=offset+row.offsetHeight-list.clientHeight
   lastActive=active
  }
  name.value=obj.recipe.name||''
  name.placeholder=title(obj)
  parent.value=obj.parent??''
  fields.forEach(update=>update(obj))
  root.inert=locked
  add.disabled=duplicate.disabled=objects.length>=32||!!mesh.lines
  del.disabled=objects.length===1
  parent.disabled=parent.options.length===1
 }
 return refresh
}
const panels=new WeakMap()
globalThis.renderStudioObjects=(host,api)=>{
 if(!panels.has(host)||!host.firstChild)panels.set(host,panel(host,api))
 panels.get(host)()
}
})()
