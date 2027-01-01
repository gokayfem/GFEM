// Gmsh 4.1 ASCII subset. Coordinates are in mm. Tag numbers are never array sizes.
;(function(){
"use strict"
function check(ok,msg){if(!ok)throw Error('MSH: '+msg)}
const order=[0,1,3,2,4,5,7,6] // swaps Gmsh and binary corner orders
const faces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]]
// Dense indices are below 50000 regardless of tag size. Encode sorted
// corners losslessly, keeping edges numeric and using one UTF-16 unit
// per face corner. The original cycle remains available for winding checks.
function edgeKey(a,b){return a<b?a*65536+b:b*65536+a}
function key(q,n=q.length){
 let a=q[0],b=q[1],c=q[2],d=q[3],t
 if(n===2)return edgeKey(a,b)
 if(a>b){t=a;a=b;b=t}
 if(n===3)return c<a?String.fromCharCode(c,a,b):String.fromCharCode(a,Math.min(b,c),Math.max(b,c))
 if(c>d){t=c;c=d;d=t}
 if(a>c){t=a;a=c;c=t}
 if(b>d){t=b;b=d;d=t}
 return String.fromCharCode(a,Math.min(b,c),Math.max(b,c),d)
}
function matches(q,p,step){
 const start=p.indexOf(q[0])
 return start>=0 && q.every((n,i)=>p[(start+step*i+4)%4]===n)
}

// Catch inverted or collapsed corners before using the element's orientation.
// The solver also checks the Jacobian at all eight integration points.
function checkCorners(X,h,tag){
 for(let i=0;i<8;i++){
  const x0=X[h[i&~1]],x1=X[h[i|1]],y0=X[h[i&~2]],y1=X[h[i|2]],z0=X[h[i&~4]],z1=X[h[i|4]]
  const ax=x1[0]-x0[0],ay=x1[1]-x0[1],az=x1[2]-x0[2]
  const bx=y1[0]-y0[0],by=y1[1]-y0[1],bz=y1[2]-y0[2]
  const cx=z1[0]-z0[0],cy=z1[1]-z0[1],cz=z1[2]-z0[2]
  const det=ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx)
  check(Number.isFinite(det)&&det>0,'inverted or degenerate Hex8 '+tag)
 }
}

function sections(text){
 check(typeof text==='string'&&text.length<=8388608 && new TextEncoder().encode(text).length<=8388608,'expected text up to 8 MiB')
 const out=new Map()
 let current='',start=0
 for(const line of text.matchAll(/[^\n]+/g)){
  const s=line[0].trim()
  if(!s)continue
  if(!current){
   check(/^\$[A-Za-z]+$/.test(s)&&!out.has(s),'invalid or duplicate section')
   check(['$MeshFormat','$Nodes','$Elements','$Entities','$PhysicalNames','$Comments'].includes(s),'unsupported section '+s)
   current=s
   start=line.index+line[0].length
  }else if(s==='$End'+current.slice(1)){
   out.set(current,text.slice(start,line.index))
   current=''
  }else check(!s.startsWith('$'),'unexpected section inside '+current)
 }
 check(!current,'missing end marker for '+current)
 check(/^4\.1\s+0\s+8$/.test(out.get('$MeshFormat')?.trim()),'expected Gmsh ASCII 4.1, data size 8')
 return out
}

function tokens(section,body){
 check(body!==undefined,'missing '+section)
 const words=/\S+/g
 function next(){
  const s=words.exec(body)?.[0]
  check(s && s.length<=80,'missing or oversized token in '+section)
  return s
 }
 function int(min=0,max=Number.MAX_SAFE_INTEGER){
  const s=next(),v=Number(s)
  if(!(/^[+-]?\d+$/.test(s)&&Number.isSafeInteger(v)&&v>=min&&v<=max))check(false,'invalid or out-of-range integer in '+section+': '+s)
  return v
 }
 function real(){
  const s=next(),v=Number(s)
  check(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)&&Number.isFinite(v),'invalid coordinate in '+section)
  return v
 }
 return {int,real,done(){check(!words.test(body),'unexpected extra data in '+section)}}
}

function readInputs(text,generic=false){
 const parts=sections(text)
 const physical=new Map(),entities=new Map(),labels=new Map(),lower=[]
 if(parts.has('$PhysicalNames')){
  const lines=parts.get('$PhysicalNames').trim().split(/\r?\n/,10002)
  check(/^\d+$/.test(lines[0].trim())&&+lines[0]===lines.length-1&&lines.length<=10001,'invalid physical name count')
  for(const line of lines.slice(1)){
   const m=/^\s*([0-3])\s+(\d+)\s+"([^"\x00-\x1f]{1,255})"\s*$/.exec(line)
   check(m&&m[3].trim()&&Number.isSafeInteger(+m[2])&&+m[2]>0,'invalid physical name')
   const id=m[1]+':'+Number(m[2])
   check(!physical.has(id),'duplicate physical tag '+id)
   physical.set(id,m[3])
  }
 }
 if(parts.has('$Entities')){
  const {int,real,done}=tokens('$Entities',parts.get('$Entities'))
  const counts=Array.from({length:4},()=>int(0,100000))
  for(let d=0;d<4;d++)for(let i=0;i<counts[d];i++){
   const id=d+':'+int(1)
   check(!entities.has(id),'duplicate entity '+id)
   const xyz=[real(),real(),real()]
   if(d)for(const v of xyz)check(real()>=v,'invalid bounds for entity '+id)
   const n=int(0,10000)
   check(d<(generic?1:2)||n<=1,'overlapping physical groups on entity '+id)
   let group
   for(let j=0;j<n;j++){
    group=int(1)
    if(generic&&d<2)lower.push([d,group])
   }
   entities.set(id,group)
   if(d)for(let j=int(0,100000);j>0;j--){
    const ref=Math.abs(int(-Number.MAX_SAFE_INTEGER))
    check(entities.has((d-1)+':'+ref),'missing bounding entity for '+id)
   }
  }
  done()
 }
 function label(d,e,dimension=3){
  const g=entities.get(d+':'+e)
  const name=g?(physical.get(d+':'+g)??['Point ','Curve ','Surface ','Volume '][d]+g):(d<dimension?'Entity '+e:'Solid')
  const id=d+':'+name
  check(!Object.hasOwn(Object.prototype,name)&&name!=='prototype','reserved group name '+name)
  check(!labels.has(id)||labels.get(id)===g,'ambiguous group name '+name)
  labels.set(id,g)
  return name
 }
 function blocks(section,limit,parse){
  const t=tokens(section,parts.get(section)),{int}=t
  const n=int(1,limit),count=int(1,limit),min=int(1),max=int(min)
  const seen=new Set()
  let lo=Infinity,hi=0
  function tag(){
   const id=int(min,max)
   if(seen.has(id))check(false,'duplicate tag '+id+' in '+section)
   seen.add(id)
   lo=Math.min(lo,id)
   hi=Math.max(hi,id)
   return id
  }
  for(let i=0;i<n;i++){
   const d=int(0,3),e=int(1)
   check(!parts.has('$Entities')||entities.has(d+':'+e),'missing entity '+d+':'+e)
   parse(t,d,e,tag,count-seen.size)
  }
  check(seen.size===count&&lo===min&&hi===max,'incorrect count or tag range in '+section)
  t.done()
 }
 const X=[],nodes=new Map()
 blocks('$Nodes',50000,({int,real},d,e,tag,left)=>{
  const param=int(0,1),n=int(0,left)
  for(let j=0;j<n;j++)nodes.set(tag(),X.length+j)
  for(let j=0;j<n;j++){
   X.push([real(),real(),real()])
   for(let k=0;k<param*d;k++)real()
  }
 })
 return {X,nodes,label,blocks,entities,physical,lower}
}

function connectivity(int,nodes,id,count){
 const conn=new Array(count)
 let repeated=false
 for(let i=0;i<count;i++){
  const t=int(1),index=nodes.get(t)
  if(index===undefined)check(false,'unknown node '+t+' in element '+id)
  for(let j=0;j<i;j++)if(conn[j]===index)repeated=true
  conn[i]=index
 }
 // Unknown nodes take precedence over duplicates in the same record.
 if(repeated)check(false,'repeated node in element '+id)
 return conn
}

function readMSH(text){
 const {X,nodes,label,blocks}=readInputs(text)
 const H=[],regions=[],surfaces=Object.create(null)
 const used=new Set(),owners=new Map(),quads=new Map()
 blocks('$Elements',100000,({int},d,e,tag,left)=>{
  const type=int(1),n=int(1,left)
  check(type===[15,1,3,5][d],'unsupported element type '+type+' in dimension '+d+' (expected Point1, Line2, Quad4 or Hex8)')
  const name=d>=2?label(d,e):null
  for(let j=0;j<n;j++){
   const id=tag()
   const conn=connectivity(int,nodes,id,1<<d)
   if(d===2){
    const k=key(conn)
    check(!quads.has(k),'duplicate or overlapping Quad4 '+id)
    quads.set(k,{name,conn,id})
   }
   if(d!==3)continue
   check(H.length<20000,'limit of 20000 Hex8 elements')
   const h=order.map(i=>conn[i])
   checkCorners(X,h,id)
   H.push(h)
   regions.push(name)
   for(const i of h)used.add(i)
   for(const face of faces){
    const q=face.map(i=>h[i]),k=key(q),previous=owners.get(k)
    check(previous!==null,'non-manifold face at Hex8 '+id)
    check(!previous||matches(q,previous,-1),'overlapping or inconsistently oriented Hex8 '+id)
    owners.set(k,previous?null:q)
   }
  }
 })
 check(H.length,'no Hex8 elements')
 for(const [k,{name,conn,id}] of quads){
  const q=owners.get(k)
  check(q!==undefined,'Quad4 '+id+' does not match a Hex8 face')
  check(q!==null,'Quad4 '+id+' is an interior face')
  check(matches(conn,q,1)||matches(conn,q,-1),'crossed Quad4 '+id)
  ;(surfaces[name]??=[]).push(q)
 }
 check(used.size===X.length,'nodes outside the Hex8 mesh')
 return {X,H,surfaces,regions}
}

// Match a trace by its corner cycle and corresponding higher-order nodes.
// Adjacent cells must have opposite cycles. Boundary records may use either.
function sameTrace(q,p,n,sign){
 if(q.length!==p.length)return false
 if(n===2)return q[0]===p[sign===1?0:1]&&q[1]===p[sign===1?1:0]&&q[2]===p[2]
 const start=p.indexOf(q[0]),wrap=i=>(i+n)%n
 if(start<0||start>=n)return false
 for(let i=0;i<n;i++){
  const j=wrap(start+sign*i)
  if(q[i]!==p[j])return false
  if(q.length>n&&q[n+i]!==p[n+wrap(j+(sign<0?-1:0))])return false
 }
 return q[2*n]===p[2*n]
}

// Sampling catches many inversions but does not prove validity of a
// high-order cell between samples. Centering avoids translation roundoff.
function checkJacobians(X,conn,locations,dim,id){
 const x=conn.map(i=>X[i].map((v,d)=>v-X[conn[0]][d]))
 for(const D of locations){
  let ax=0,ay=0,az=0,bx=0,by=0,bz=0,cx=0,cy=0,cz=dim===2?1:0
  for(let i=0;i<x.length;i++){
   const v=x[i],r=D[i][1],s=D[i][2],t=D[i][3]
   ax+=r*v[0];ay+=r*v[1]
   bx+=s*v[0];by+=s*v[1]
   cx+=t*v[0];cy+=t*v[1]
   if(dim===3){az+=r*v[2];bz+=s*v[2];cz+=t*v[2]}
  }
  const det=ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx)
  if(!(Number.isFinite(det)&&det>1e-12*Math.hypot(ax,ay,az)*Math.hypot(bx,by,bz)*Math.hypot(cx,cy,cz)))check(false,
    'inverted or degenerate mapping in element '+id)
 }
}

// Mixed conforming solid or XY plane mesh. Preserves Gmsh node order,
// uses the highest dimension as the body, and orients boundary traces
// using the parent element. Material properties are editable placeholders.
function readElements(text){
 const Shapes=typeof module!=='undefined'?require('../mesh/shapes'):globalThis.Shapes
 const {X,nodes,blocks,entities,label,physical,lower}=readInputs(text,true)
 // Same limits as the Elements solver.
 check(X.length<=12000,'mesh has '+X.length+' nodes, limit is 12000. Use a coarser mesh.')
 const spec=new Map([[15,[0,1]],[1,[1,2]],[8,[1,3]]])
 for(const [name,S] of Object.entries(Shapes))spec.set(S.gmsh,[S.dim,S.nodes.length,name])
 const cells=[[],[],[],[]]
 blocks('$Elements',100000,({int},d,e,tag,left)=>{
  const gmsh=int(1),n=int(1,left)
  const [dim,count,type]=spec.get(gmsh)??[]
  check(d===dim,'unsupported element type '+gmsh+' in dimension '+d)
  for(let j=0;j<n;j++){
   const id=tag()
   const conn=connectivity(int,nodes,id,count)
   if(d)cells[d].push({id,e,type,conn})
  }
 })
 const dim=cells[3].length?3:2
 check(cells[dim].length&&cells[dim].length<=10000,'expected 1 to 10000 solid or plane elements')
 if(dim===2)check(X.every(v=>Math.abs(v[2])<1e-10),'plane mesh must lie in the XY plane')
 const materials=Object.create(null),groups=Object.create(null),elements=[]
 const owners=new Map(),edgeNodes=new Map(),used=new Set(),samples=new Map()
 for(const {id,e,type,conn} of cells[dim]){
  const material=label(dim,e,dim),S=Shapes[type]
  if(!samples.has(type))samples.set(type,[...S.nodes,...S.quad].map(x=>S.eval(...x)))
  checkJacobians(X,conn,samples.get(type),dim,id)
  elements.push({type,nodes:conn,material})
  materials[material]??=dim===2?{E:70000,nu:.3,thickness:1}:{E:70000,nu:.3}
  for(const i of conn)used.add(i)
  for(const [a,b,m] of S.edges){
   const k=edgeKey(conn[a],conn[b]),mid=conn[m]
   check(!edgeNodes.has(k)||mid===edgeNodes.get(k),'nonconforming edge at element '+id)
   edgeNodes.set(k,mid)
  }
  const traces=dim===3?S.faceNodes:S.edges
  traces.forEach((local,i)=>{
   const q=local.map(v=>conn[v]),n=dim===3?S.faces[i].length:2
   const k=key(q,n),prev=owners.get(k)
   if(!prev){owners.set(k,{q});return}
   check(!prev.interior,'non-manifold boundary at element '+id)
   check(sameTrace(q,prev.q,n,-1),'overlap or incompatible trace at element '+id)
   prev.interior=true
  })
 }
 check(used.size===X.length,'nodes outside the solid or plane mesh')
 for(const {id,e,type,conn} of cells[dim-1]){
  const n=dim===3?Shapes[type].corners:2
  const owner=owners.get(key(conn,n))
  check(owner,'boundary element '+id+' has no parent face or edge')
  check(!owner.tagged,'duplicate boundary element '+id)
  owner.tagged=true
  const q=owner.q
  check(sameTrace(conn,q,n,1)||sameTrace(conn,q,n,-1),'incompatible boundary element '+id)
  // Gmsh SaveAll can include unnamed interior interfaces.
  if(owner.interior){
   check(!entities.get((dim-1)+':'+e),'physical group on interior boundary element '+id)
   continue
  }
  const name=label(dim-1,e,dim)
  ;(groups[name]??=[]).push(q)
 }
 const model={nodes:X,elements,materials,groups,supports:[],loads:[]}
 // Elements has no node sets, so name the lower-dimensional groups left out.
 const dropped=[...new Set(lower.filter(([d])=>d<dim-1).map(([d,g])=>d+':'+g))].map(id=>{
  const [d,g]=id.split(':')
  return physical.get(id)??['Point ','Curve '][d]+g
 })
 if(dropped.length)model.notes='Skipped '+(dim===3?'point and edge':'point')+' groups ('+dropped.length+'): '+
  dropped.slice(0,8).join(', ')+(dropped.length>8?' and '+(dropped.length-8)+' more':'')+
  '. Only '+(dim===3?'surface':'edge')+' groups are imported.'
 return model
}

// Two-region discrete arch. Sparse node tags and reversed boundary winding
// exercise the same import path as a user-selected file.
function arch(){
 const names=['Root','Tip','Front','Rear','Bottom','Top','Core','Cap']
 const groups=names.map(()=>[]),points=[]
 const n=12,node=(i,j,k)=>101+3*(9*i+3*j+k)
 for(let i=0;i<=n;i++)for(let j=0;j<=2;j++)for(let k=0;k<=2;k++){
  points.push([node(i,j,k),10*i,18*(j-1),10*(k-1)+Number((22*Math.sin(Math.PI*i/n)).toFixed(8))])
  if(i===n||j===2||k===2)continue
  const h=order.map((_,b)=>node(i+(b&1),j+((b>>1)&1),k+(b>>2)))
  groups[k+6].push(order.map(b=>h[b]))
  ;[i===0,i===n-1,j===0,j===1,k===0,k===1].forEach((outer,f)=>{
   if(outer)groups[f].push(faces[f].map(b=>h[b]).reverse())
  })
 }
 const dim=i=>i<6?2:3
 const lines=['$MeshFormat','4.1 0 8','$EndMeshFormat','$PhysicalNames','8',
  ...names.map((name,i)=>dim(i)+' '+(20+i)+' "'+name+'"'),'$EndPhysicalNames','$Entities','0 0 6 2']
 groups.forEach((g,i)=>{
  const xyz=g.flat().map(t=>points[(t-101)/3])
  const bounds=[Math.min,Math.max].flatMap(fn=>[1,2,3].map(a=>fn(...xyz.map(p=>p[a]))))
  lines.push([i+1,...bounds,1,20+i,0].join(' '))
 })
 const nn=points.length,ne=groups.flat().length
 lines.push('$EndEntities','$Nodes',[2,nn,101,points[nn-1][0]].join(' '))
 for(let k=0;k<2;k++){
  const p=points.filter((_,i)=>+(i%3===2)===k)
  lines.push('3 '+(7+k)+' 0 '+p.length,...p.map(r=>r[0]),...p.map(r=>r.slice(1).join(' ')))
 }
 lines.push('$EndNodes','$Elements',[8,ne,10,10*ne].join(' '))
 let tag=0
 groups.forEach((g,i)=>{
  lines.push([dim(i),i+1,i<6?3:5,g.length].join(' '))
  for(const q of g)lines.push([tag+=10,...q].join(' '))
 })
 lines.push('$EndElements','')
 return lines.join('\n')
}
const demoMSH=arch()
if(typeof module!=='undefined'&&module.exports)module.exports={readMSH,readElements,demoMSH}
else Object.assign(globalThis,{readMSH,readElements,demoMSH})
})()

