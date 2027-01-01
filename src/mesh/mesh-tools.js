// Structured Cartesian and swept Hex8 grids. Coordinates in mm, Elements ordering.
;(()=>{
'use strict'
const axes=[0,1,2]
const labels=['Xmin','Xmax','Ymin','Ymax','Zmin','Zmax']
const traces=[[0,4,7,3],[1,2,6,5],[0,1,5,4],[2,3,7,6],[0,3,2,1],[4,5,6,7]]
function check(ok,msg){if(!ok)throw Error('Mesh: '+msg)}
function fields(x,keys,path){
 check(x&&typeof x==='object'&&!Array.isArray(x),path+' must be an object.')
 for(const k of Object.keys(x))check(keys.includes(k),'Unsupported '+path+'.'+k)
}
function list(x,max,path){
 check(Array.isArray(x)&&x.length<=max,path+' must be an array of up to '+max+' entries.')
 return x
}
function coord(x){return Number.isFinite(x)&&Math.abs(x)<=1e9}
function size(x){check(Number.isFinite(x)&&x>0,'Size must be finite and positive.')}
function box(b,extra,path){
 fields(b,['min','max',...extra],path)
 for(const p of [b.min,b.max])check(Array.isArray(p)&&p.length===3&&axes.every(i=>coord(p[i])),path+' needs three coordinates per corner within ±1e9 mm.')
 check(axes.every(i=>b.min[i]<b.max[i]),path+' must have positive extent on every axis.')
}
const intersects=(a,b)=>axes.every(i=>a.min[i]<b.max[i]&&b.min[i]<a.max[i])
function grid(c,legacy){
 fields(c,['name','size','boxes','cuts','refinements','planes'],'config')
 const {name,size:h,boxes,cuts=[],refinements=[],planes=[[],[],[]]}=c
 check(name===undefined||typeof name==='string'&&name.trim()&&name.length<=200,'Invalid case name.')
 size(h)
 check(list(boxes,64,'boxes').length,'Add at least one body.')
 const ids=new Set()
 for(const [i,b] of boxes.entries()){
  box(b,['id'],'boxes['+i+']')
  check(typeof b.id==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(b.id)&&!(b.id in Object.prototype)&&b.id!=='prototype'&&!ids.has(b.id),'Use unique body IDs beginning with a letter, up to 48 letters, digits, underscores or hyphens.')
  ids.add(b.id)
  for(let j=0;j<i;j++)check(!intersects(b,boxes[j]),'Overlapping bodies '+boxes[j].id+' and '+b.id+'.')
 }
 for(const [i,b] of list(cuts,64,'cuts').entries()){
  box(b,[],'cuts['+i+']')
  check(boxes.some(a=>intersects(a,b)),'Cut '+i+' misses all bodies.')
 }
 for(const [i,b] of list(refinements,64,'refinements').entries()){
  box(b,['size'],'refinements['+i+']')
  size(b.size)
  check(b.size<=h&&boxes.some(a=>intersects(a,b)),'Refinement '+i+' must intersect a body and use a size at most the global size.')
 }
 check(list(planes,3,'planes').length===3,'Provide three arrays of plane coordinates.')
 return axes.map(i=>{
  const lo=Math.min(...boxes.map(b=>b.min[i])),hi=Math.max(...boxes.map(b=>b.max[i]))
  const stops=new Set([lo,hi])
  for(const x of list(planes[i],256,'planes['+i+']')){
   check(coord(x)&&x>=lo&&x<=hi,'Plane outside model bounds.')
   stops.add(x)
  }
  for(const b of [...boxes,...cuts,...refinements])for(const x of [b.min[i],b.max[i]])if(x>lo&&x<hi)stops.add(x)
  const sorted=[...stops].sort((a,b)=>a-b),points=[lo]
  for(let j=1;j<sorted.length;j++){
   const a=sorted[j-1],b=sorted[j]
   // Extend splits across the domain so no hanging nodes are created.
   if(!boxes.some(r=>a>=r.min[i]&&b<=r.max[i])){points.push(b);continue}
   let target=h
   for(const r of refinements)if(a>=r.min[i]&&b<=r.max[i])target=Math.min(target,r.size)
   // Ignore roundoff so a 0.3 span at size 0.1 stays three cells.
   const ratio=(b-a)/target,n=Math.max(1,Math.ceil(legacy?ratio:ratio-1e-9*Math.max(1,ratio)))
   check(n+points.length<=12000,'Too many subdivisions. Increase size.')
   check((b-a)/n>Math.max(1,Math.abs(a),Math.abs(b))*1e-12,'Nearly coincident planes. Check units, coordinates and size.')
   for(let k=1;k<n;k++)points.push(a+(b-a)*k/n)
   points.push(b)
  }
  return points
 })
}
// At each boundary vertex, incident faces must form one cycle. Disallow
// accidental point/edge welds, including those introduced by cuts.
function checkLinks(groups,count){
 // Structured grids have at most two neighbors per logical axis, even
 // at the periodic seam. Node IDs fit in 16 bits under the 12000 cap.
 const stride=6,degree=new Uint8Array(count),order=new Uint16Array(count)
 const from=new Uint16Array(count*stride),to=new Uint16Array(count*stride)
 let used=0
 for(const group of Object.values(groups))for(const q of group)for(let j=0;j<4;j++){
  const id=q[j],a=q[(j+3)%4],base=id*stride,n=degree[id]
  if(!n)order[used++]=id
  for(let p=base;p<base+n;p++)if(from[p]===a)throw Error('Mesh: Non-manifold edge. Bodies may join through faces only.')
  check(n<stride,'Non-manifold edge. Bodies may join through faces only.')
  from[base+n]=a
  to[base+n]=q[(j+1)%4]
  degree[id]++
 }
 for(let i=0;i<used;i++){
  const id=order[i],base=id*stride,end=base+degree[id]
  let at=from[base]
  for(let step=base;step<end;step++){
   let p=base
   while(p<end&&from[p]!==at)p++
   if(p===end)throw Error('Mesh: Non-manifold point at node '+id+'. Bodies may join through faces only.')
   at=to[p]
   from[p]=65535 // consumed
  }
 }
}
function face(ns,f){
 const t=traces[f]
 return [ns[t[0]],ns[t[1]],ns[t[2]],ns[t[3]]]
}
// Full 360° sweep about +Z. The local Hex8 axes are radial, increasing
// azimuth and axial. Reuse sector zero at the seam instead of welding.
function pipeExample(){
 return {kind:'pipe',name:'Cylindrical sleeve',innerRadius:15,outerRadius:20,length:60,hoop:32,radial:2,axial:8}
}
function pipe(c){
 fields(c,['kind','name','innerRadius','outerRadius','length','hoop','radial','axial'],'pipe')
 const {name='Cylindrical sleeve',innerRadius:ri,outerRadius:ro,length,hoop,radial,axial}=c
 check(typeof name==='string'&&name.trim()&&name.length<=200,'Invalid pipe name.')
 check([ri,ro,length].every(x=>coord(x)&&x>0)&&ro>ri,
  'Require positive length and 0 < inner radius < outer radius, up to 1e9 mm.')
 check([hoop,radial,axial].every(Number.isSafeInteger)&&hoop>=8&&radial>=1&&axial>=1,
  'Use whole divisions, at least 8 around the hoop and 1 radially and axially.')
 check(hoop*radial*axial<=10000,'Limit of 10000 cells exceeded. Reduce divisions.')
 check(hoop*(radial+1)*(axial+1)<=12000,'Limit of 12000 nodes exceeded. Reduce divisions.')
 const delta=2*Math.PI/hoop,dz=length/axial,dr=(ro-ri)/radial
 // det J = dr dz r sin(delta) / 8 over each bilinear annular sector.
 // Its minimum is at the bore. Reject poorly resolved lengths before allocation.
 const determinant=dr*dz*ri*Math.sin(delta)/8
 check(Number.isFinite(determinant)&&determinant>0&&
  Math.min(dr,dz,ri*Math.sin(delta))>1e-12*Math.max(1,ro,length),
  'Pipe dimensions or divisions create nearly collapsed cells.')
 const turn=Array.from({length:hoop},(_,j)=>[Math.cos(delta*j),Math.sin(delta*j)])
 const groups={Start:[],End:[],Bore:[],Outside:[]}
 const {nodes,elements}=sweep(c,length,'Pipe',groups,()=>groups.Outside,(i,j)=>{
  const r=i===radial?ro:ri+dr*i
  return turn[j].map(x=>x*r)
 })
 return {name,notes:'Straight +Z sleeve with '+hoop+' flat hoop facets. Start at Z = 0, End at Z = '+length+
  ' mm. Bore and Outside are the two walls. Verify the placeholder material and assign boundary conditions.',
  nodes,elements,materials:{Pipe:{E:70000,nu:.3}},groups,supports:[],loads:[]}
}
function sweep({hoop,radial,axial},length,material,groups,outside,xy){
 const nodes=[],elements=[],dz=length/axial
 const start=groups.Start??groups.Zmin,end=groups.End??groups.Zmax
 const layer=hoop*(radial+1)
 // All layers use the same transverse coordinates.
 for(let i=0;i<=radial;i++)for(let j=0;j<hoop;j++){
  const p=xy(i,j)
  nodes.push([p[0],p[1],0])
 }
 for(let k=1;k<=axial;k++){
  const z=k===axial?length:k*dz
  for(let p=0;p<layer;p++)nodes.push([nodes[p][0],nodes[p][1],z])
 }
 for(let k=0;k<axial;k++)for(let i=0;i<radial;i++)for(let j=0;j<hoop;j++){
  const a=k*layer+i*hoop+j,d=j+1===hoop?a+1-hoop:a+1
  const b=a+hoop,c=d+hoop
  const ns=[a,b,c,d,a+layer,b+layer,c+layer,d+layer]
  elements.push({type:'Hex8',material,nodes:ns})
  if(i===0)groups.Bore.push(face(ns,0))
  if(i+1===radial)outside(j).push(face(ns,1))
  if(k===0)start.push(face(ns,4))
  if(k+1===axial)end.push(face(ns,5))
 }
 checkLinks(groups,nodes.length)
 return {nodes,elements}
}
function boreExample(){
 return {kind:'bore',name:'Plate with through hole',width:80,height:50,thickness:6,radius:10,hoop:32,radial:4,axial:2}
}
function bore(c){
 fields(c,['kind','name','width','height','thickness','radius','hoop','radial','axial'],'bore')
 const {name='Plate with through hole',width,height,thickness,radius,hoop,radial,axial}=c
 check(typeof name==='string'&&name.trim()&&name.length<=200,'Invalid plate name.')
 check([width,height,thickness,radius].every(x=>coord(x)&&x>0)&&2*radius<Math.min(width,height),
  'Use positive plate dimensions up to 1e9 mm. The hole diameter must be smaller than both width and height.')
 check([hoop,radial,axial].every(Number.isSafeInteger)&&hoop>=8&&hoop%4===0&&radial>=1&&axial>=1,
  'Use a hoop count divisible by 4 and at least 8, with positive whole radial and axial divisions.')
 check(hoop*radial*axial<=10000&&hoop*(radial+1)*(axial+1)<=12000,'Reduce divisions to at most 10000 cells and 12000 nodes.')
 const a=width/2,b=height/2,n=hoop/4
 const tol=1e-12*Math.max(1,width,height,thickness)
 check(Math.min(thickness/axial,(Math.min(a,b)-radius)/radial)>tol,'Nearly collapsed plate layer.')
 const groups={Bore:[],Xmin:[],Xmax:[],Ymin:[],Ymax:[],Zmin:[],Zmax:[]}
 const walls=[groups.Ymin,groups.Xmax,groups.Ymax,groups.Xmin]
 // Rays through equally spaced perimeter points hit every corner exactly.
 // Adjacent rays bound convex quadrilateral sectors with positive signed area.
 const rays=Array.from({length:hoop},(_,j)=>{
  const t=2*(j%n)/n-1
  const [x,y]=[[a*t,-b],[a,b*t],[-a*t,b],[-a,-b*t]][Math.floor(j/n)]
  const d=Math.hypot(x,y)
  return {x,y,u:x/d,v:y/d}
 })
 for(const [j,{u,v}] of rays.entries()){
  const next=rays[(j+1)%hoop]
  check(radius*(u*next.v-v*next.u)>tol,'Nearly collapsed bore facet. Check plate aspect ratio and divisions.')
 }
 const {nodes,elements}=sweep(c,thickness,'Plate',groups,j=>walls[Math.floor(j/n)],(i,j)=>{
  const {x,y,u,v}=rays[j],t=i/radial
  return [radius*u*(1-t)+x*t,radius*v*(1-t)+y*t]
 })
 return {name,notes:'Centered through hole with flat bore facets. Verify the Plate material and boundary conditions.',
  nodes,elements,materials:{Plate:{E:70000,nu:.3}},groups,supports:[],loads:[]}
}
function loadedBore(){
 const geometry=boreExample(),model=create(geometry)
 model.supports=[{group:'Xmin',values:[0,0,0]}]
 model.loads=[{kind:'force',group:'Bore',vector:[1000,0,0]}]
 model.notes='Xmin clamped. Total 1000 N along +X distributed over the entire bore wall. Idealized load without pin contact.'
 return {model,geometry,options:{}}
}
// legacy reproduces the unrounded grid of meshes saved before the tolerance.
function create(config,legacy=false){
 if(config?.kind==='bore')return bore(config)
 if(config?.kind==='pipe')return pipe(config)
 const points=grid(config,legacy===true),{boxes,cuts=[]}=config
 const [nx,ny,nz]=points.map(a=>a.length)
 check(nx*ny*nz<=500000,'Cartesian grid too large. Reduce planes or increase size.')
 const cells=new Uint8Array(nx*ny*nz)
 const index=(x,y,z)=>x+nx*(y+ny*z)
 function paint(b,id){
  const corner=p=>points.map((a,i)=>a.indexOf(Math.max(a[0],Math.min(a.at(-1),p[i]))))
  const [x,y,z]=corner(b.min),[u,v,w]=corner(b.max)
  for(let k=z;k<w;k++)for(let j=y;j<v;j++)cells.fill(id,index(x,j,k),index(u,j,k))
 }
 boxes.forEach((b,i)=>paint(b,i+1))
 cuts.forEach(b=>paint(b,0))
 const nodes=[],elements=[],groups={},materials={}
 // Grid addresses are bounded by the Cartesian cap. Store node ID + 1
 // so zero means unvisited and numbering follows first use.
 const lookup=new Uint16Array(cells.length),layer=nx*ny
 const steps=[-1,1,-nx,nx,-layer,layer]
 const names=boxes.map(b=>labels.map(label=>b.id+'_'+label))
 function node(id){
  if(lookup[id])return lookup[id]-1
  check(nodes.length<12000,'Limit of 12000 nodes exceeded. Increase size.')
  lookup[id]=nodes.push([points[0][id%nx],points[1][Math.floor(id/nx)%ny],points[2][Math.floor(id/layer)]])
  return lookup[id]-1
 }
 for(let i=0;i<cells.length;i++)if(cells[i]){
  check(elements.length<10000,'Limit of 10000 cells exceeded. Increase size.')
  const material=boxes[cells[i]-1].id
  materials[material]??={E:70000,nu:.3}
  const u=i+layer
  const conn=[node(i),node(i+1),node(i+nx+1),node(i+nx),node(u),node(u+1),node(u+nx+1),node(u+nx)]
  elements.push({type:'Hex8',material,nodes:conn})
  for(let j=0;j<6;j++)if(!cells[i+steps[j]]){
   const name=names[cells[i]-1][j]
   ;(groups[name]??=[]).push(face(conn,j))
  }
 }
 for(const b of boxes)check(Object.hasOwn(materials,b.id),'Cuts removed body '+b.id+'.')
 checkLinks(groups,nodes.length)
 return {name:config.name??'Box assembly',notes:'Shared nodes bond touching faces. Materials are placeholders. Verify each body and assign boundary conditions.',nodes,elements,materials,groups,supports:[],loads:[]}
}
function repair(m){
 fields(m,['name','notes','mode','type','solver','props','materials','nodes','elements','groups','supports','loads'],'unassigned mesh')
 for(const k of ['supports','loads'])if(k in m)list(m[k],0,k)
 const nodes=list(m.nodes,50000,'nodes'),used=new Set()
 function ref(i){
  check(Number.isInteger(i)&&i>=0&&i<nodes.length,'Invalid node index.')
  used.add(i)
 }
 for(const e of list(m.elements,10000,'elements')){
  check(['Hex8','Hex8I','Hex20','Hex27','Tet4','Tet10','Wedge6','Wedge15','Wedge18','Pyramid5','Pyramid13','Pyramid14'].includes(e?.type),'Repair requires solid elements.')
  for(const i of list(e.nodes,27,'connectivity'))ref(i)
 }
 const indices=[...used].sort((a,b)=>a-b),map=new Map(indices.map((v,i)=>[v,i]))
 const next=structuredClone(m)
 next.nodes=indices.map(i=>next.nodes[i])
 next.elements=next.elements.map(e=>({...e,nodes:e.nodes.map(i=>map.get(i))}))
 if('groups' in next)next.groups=Object.fromEntries(Object.entries(next.groups).map(([name,q])=>
  [name,list(q,60000,'facets').map(face=>list(face,9,'facet').map(i=>{
   check(map.has(i),'Group references an unused node.')
   return map.get(i)
  }))]
 ))
 const lib=typeof module!=='undefined'?require('../mechanics/elements'):globalThis.ElementLibrary
 const top=lib.topology(next)
 for(const q of Object.values(next.groups||{}))for(const face of q){
  const key=face.slice().sort((a,b)=>a-b).join(',')
  check(top.bounds.has(key),'Repair expects complete exterior facets.')
 }
 return {model:next,removed:nodes.length-next.nodes.length}
}
function example(){
 return {name:'Stepped bracket',size:5,boxes:[
  {id:'Base',min:[0,0,0],max:[60,30,10]},
  {id:'Wall',min:[0,0,10],max:[10,30,40]}
 ],cuts:[{min:[35,10,0],max:[45,20,10]}],planes:[[20],[],[]],
 refinements:[{min:[30,5,0],max:[50,25,10],size:2.5}]}
}
const api={create,example,pipeExample,boreExample,loadedBore,repair}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMMeshTools=api
})()



