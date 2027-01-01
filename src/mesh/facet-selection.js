// All memberships are full exterior facets in the solver's ordering.
;(()=>{
'use strict'
const library=()=>typeof module!=='undefined'?require('../mechanics/elements'):ElementLibrary
const key=ns=>ns.slice().sort((a,b)=>a-b).join(',')
const sub=(x,y)=>x.map((v,i)=>v-y[i])
const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0)
const cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]]
function normal(X,{nc,inds}){
 const [a,b,c,d]=inds.slice(0,nc).map(n=>X[n])
 const n=nc===2?[b[1]-a[1],a[0]-b[0],0]:nc===3?cross(sub(b,a),sub(c,a)):cross(sub(c,a),sub(d,b))
 const len=Math.hypot(...n)
 return len>0?n.map(x=>x/len):null
}
function plane(top,axis,position,tolerance){
 if(![0,1,2].includes(axis)||!Number.isFinite(position)||!Number.isFinite(tolerance)||tolerance<0)
  throw Error('Enter a finite plane coordinate and a nonnegative tolerance.')
 return [...top.bounds].filter(([,s])=>s.inds.every(i=>Math.abs(top.X[i][axis]-position)<=tolerance)).map(([id])=>id)
}
// Seeded flood across shared edges, or shared endpoints in 2D. Stop at
// non-manifold branches, mismatched midsides and changes of material.
function grow(top,seed,degrees){
 if(!Number.isFinite(degrees)||degrees<0||degrees>90)throw Error('Use a normal angle from 0 to 90 degrees.')
 if(!top.bounds.has(seed))throw Error('Pick a seed facet in the viewport.')
 const links=new Map(),map=new Map()
 for(const [id,s] of top.bounds){
  const {inds,nc}=s,adj=[]
  for(let i=0;i<nc;i++){
   const corner=inds[i],next=inds[(i+1)%nc],mid=inds.length>nc?inds[i+nc]:null
   const edge=nc===2?'p'+corner:key([corner,next])+':'+(mid??'')
   if(!links.has(edge))links.set(edge,[])
   const list=links.get(edge);list.push(id);adj.push(list)
  }
  map.set(id,{normal:normal(top.X,s),material:s.e.e.material,dim:s.e.t.dim,adj})
 }
 const minDot=Math.cos(degrees*Math.PI/180)-1e-12,seen=new Set([seed])
 for(const id of seen){
  const a=map.get(id)
  if(!a.normal)continue
  for(const list of a.adj)if(list.length===2)for(const other of list){
   if(seen.has(other))continue
   const b=map.get(other)
   if(a.material===b.material&&a.dim===b.dim&&b.normal&&dot(a.normal,b.normal)>=minDot)seen.add(other)
  }
 }
 return [...seen]
}
function measure(top,ids){
 const facets=[],nodes=new Set()
 let area=0
 for(const id of new Set(ids)){
  const s=top.bounds.get(id)
  if(!s)throw Error('The mesh no longer contains a selected facet.')
  const da=library().area(top,s)
  if(!Number.isFinite(da)||da<0)throw Error('Invalid facet area.')
  area+=da
  facets.push([...s.inds])
  for(const i of s.inds)nodes.add(i)
 }
 return {facets,area,nodes:nodes.size}
}
function create(m,ids,name,action){
 const lib=library(),selection=measure(lib.topology(m),ids)
 if(!selection.facets.length)throw Error('Select at least one exterior facet.')
 if(typeof name!=='string'||!name.trim()||name!==name.trim()||name.length>80||/[\x00-\x1f"\\]/.test(name)||
    name in Object.prototype||name==='prototype'||Object.hasOwn(m.groups||{},name))
    throw Error('Use a unique region name of 1–80 characters without quotes or backslashes.')
 const next={...m,groups:{...m.groups,[name]:selection.facets}}
 if(action?.values){
  if(!action.values.some(Number.isFinite))throw Error('Restrain at least one translation.')
  next.supports=[...(m.supports||[]),{group:name,values:action.values}]
 }else if(action){
  if(m.modal||!selection.area)throw Error('Loading requires positive area and a nonmodal study.')
  next.loads=[...(m.loads||[]),{...action,group:name}]
  for(const k of ['steps','transient'])if(Array.isArray(m[k]?.loadFactors))
   next[k]={...m[k],loadFactors:[...m[k].loadFactors,null]}
 }
 lib.preview(next)
 return next
}
// Never reconstruct a face from the union of load or support nodes.
function assignments(m){
 const sides=new Map()
 for(const [items,tag] of [[m.supports,'restraint'],[m.loads,'load'],[m.obstacles,'load']]){
  for(const q of items||[]){
   if(!q.group||q.kind==='nodal')continue
   for(const nodes of m.groups[q.group])sides.set(key(nodes),tag)
  }
 }
 return sides
}
// Material regions reassign volume or plane cells. Case indices are zero-based,
// while manual element numbers follow the one-based probe in the viewport.
function materialCells(top,rule){
 const ids=new Set()
 const add=i=>{
  if(!Number.isInteger(i)||i<0||i>=top.cells.length)throw Error('Choose element numbers from 1 to '+top.cells.length+'.')
  ids.add(i)
 }
 if(rule?.kind==='ids'){
  if(typeof rule.text!=='string'||!rule.text.trim()||rule.text.length>60000)throw Error('Enter element numbers, e.g. 1, 3-5.')
  let budget=2*top.cells.length
  for(const token of rule.text.split(',')){
   const m=/^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(token)
   if(!m)throw Error('Use comma-separated positive numbers and ranges, e.g. 1, 3-5.')
   const a=Number(m[1]),b=Number(m[2]??m[1])
   if(a>b||a<1||b>top.cells.length)throw Error('Choose increasing ranges from 1 to '+top.cells.length+'.')
   if((budget-=b-a+1)<0)throw Error('Too many repeated element numbers.')
   for(let i=a;i<=b;i++)add(i-1)
  }
 }else if(rule?.kind==='material'){
  if(rule.name!==null&&typeof rule.name!=='string')throw Error('Choose a source material.')
  for(const c of top.cells)if((c.e.material??null)===rule.name)add(c.id)
 }else if(rule?.kind==='interval'){
  const {axis,lo,hi}=rule
  if(![0,1,2].includes(axis)||![lo,hi].every(Number.isFinite)||lo>hi)throw Error('Supply a coordinate interval with minimum ≤ maximum.')
  for(const c of top.cells){
   const count=c.t.corners
   if(!count)throw Error('Coordinate selection requires only solid or plane cells.')
   const value=c.ns.slice(0,count).reduce((s,i)=>s+top.X[i][axis],0)/count
   if(value>=lo&&value<=hi)add(c.id)
  }
 }else if(rule?.kind==='owners'){
  for(const id of rule.facets||[]){
   const side=top.bounds.get(id)
   if(!side)throw Error('The mesh no longer contains a selected facet.')
   add(side.e.id)
  }
 }else throw Error('Choose a cell selection method.')
 if(!ids.size)throw Error('No cells selected.')
 const faces=new Set()
 for(const [id,s] of top.bounds)if(ids.has(s.e.id))faces.add(id)
 const source=top.cells[ids.values().next().value].e.material??null
 for(const i of ids){
  const c=top.cells[i]
  if(!(c.t.dim===2||c.t.dim===3))throw Error('Select solid or plane elements only.')
  if((c.e.material??null)!==source)throw Error('Select cells from just one source material.')
  if(c.e.props)throw Error('Resolve cell property overrides in JSON before splitting materials.')
  if(c.pr.layers||c.pr.plastic||c.pr.hyperelastic||c.pr.interface||c.pr.viscosity)
   throw Error('Only linear elastic regions can be split.')
 }
 return {ids,faces,source}
}
function splitMaterial(model,rule,name){
 const lib=library(),top=lib.topology(model)
 if(model.steps?.restart||model.transient?.restart)throw Error('Remove the restart state before creating a material.')
 if(typeof name!=='string'||!name.trim()||name!==name.trim()||name.length>80||/[\x00-\x1f"\\]/.test(name)||
    name in Object.prototype||['prototype','*'].includes(name)||Object.hasOwn(model.materials||{},name))
    throw Error('Use a unique material name of 1–80 characters. Quotes, backslashes and * are reserved.')
 const {ids,source}=materialCells(top,rule)
 const data=structuredClone({...model.props,...(source===null?{}:model.materials[source])})
 if(source!==null&&model.props?.catalog&&!model.materials[source].catalog)delete data.catalog
 const next=structuredClone(model)
 next.materials??={}
 next.materials[name]=data
 for(const i of ids)next.elements[i].material=name
 lib.preview(next)
 return next
}
const api={key,plane,grow,measure,create,assignments,materialCells,splitMaterial}
if(typeof module!=='undefined')module.exports=api
else globalThis.FacetSelection=api
})()

