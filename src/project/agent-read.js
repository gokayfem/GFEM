// Read only the effective study, with bounded lists and no matrix factorization.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const P=node?require('./project'):globalThis.GFEMProject
const L=node?require('../mechanics/elements'):globalThis.ElementLibrary
const F=node?require('../mesh/facet-selection'):globalThis.FacetSelection
function region(p,id,group){
 const {model,part}=P.resolve(p,id)
 if(typeof group!=='string'||!Object.hasOwn(model.groups??{},group))throw Error('Unknown named region. Inspect the available groups first.')
 const rows=model.groups[group]
 const top=L.topology(model)
 const {facets,area,nodes}=F.measure(top,rows.map(F.key))
 if(!facets.length)throw Error('The region has no exterior facets.')
 const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
 for(const face of facets)for(const i of face)model.nodes[i].forEach((x,k)=>{
  min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x)
 })
 const result={partId:part.id,group,facets:facets.length,nodes,boundsMm:{min,max}}
 if(model.elements.every(e=>L.types[e.type]?.dim===3))result.areaMm2=area
 return result
}
function expected(m,study,cursor,size){
 if(study.kind!=='structural'||study.temperature!=null||study.material!=null||study.options.pressureMaps||
    m.gravity||m.steps||m.transient||m.modal||m.contact||m.obstacles||m.equations?.length||
    m.elements.some(e=>L.types[e.type]?.dim!==3))return null
 const origin=study.options.origin??[0,0,0]
 if(!Array.isArray(origin)||origin.length!==3||!origin.every(Number.isFinite))return null
 const forceN=[0,0,0],momentNmm=[0,0,0]
 // Use native load assembly for signs, areas and distributions. Return one page.
 let index=-1
 const contributors=[]
 const {f}=L.preview(m,(kind,group,areaMm2)=>{
  ++index
  if(index<cursor||index>=cursor+size)return
  const vector=[0,0,0]
  contributors.push({index,kind,group,areaMm2,forceN:vector})
  return (_point,d,value)=>{if(d<3)vector[d]+=value}
 })
 f.forEach((v,i)=>{
  for(let d=0;d<3;d++){
   const j=(d+1)%3,k=(d+2)%3
   forceN[d]+=v[d]
   momentNmm[d]+=(m.nodes[i][j]-origin[j])*v[k]-(m.nodes[i][k]-origin[k])*v[j]+(v[d+3]??0)
  }
 })
 if(![...forceN,...momentNmm,...contributors.flatMap(c=>c.forceN)].every(Number.isFinite))return null
 return {forceN,momentNmm,originMm:origin,contributors,scope:'All input loads. Contributors follow the current page. No solved reactions.'}
}
function inspect(p,id,cursor=0){
 if(!Number.isSafeInteger(cursor)||cursor<0)throw Error('Use a nonnegative integer cursor.')
 const size=12
 let more=false
 const page=(xs,fn)=>{if(xs.length>cursor+size)more=true;return xs.slice(cursor,cursor+size).map((x,i)=>fn(x,cursor+i))}
 const summary={name:p.name,units:p.units,studies:page(p.studies,s=>({id:s.id,name:s.name,part:s.part,kind:s.kind,loadcase:s.loadcase}))}
 if(id==null)return summary
 const {part,study,model:m}=P.resolve(p,id)
 const condition=(q,index)=>({index,group:q.group,nodeCount:q.nodes?.length,kind:q.kind,
  vector:q.vector,value:q.value,values:q.values,basis:q.basis,point:q.point,moment:q.moment,linear:q.linear})
 const materials=Object.entries(m.materials??{})
 if(m.props)materials.unshift(['defaults',m.props])
 const data={...summary,study:{id,name:study.name,kind:study.kind,loadcase:study.loadcase,temperature:study.temperature,material:study.material},
  part:{id:part.id,name:part.name,nodes:m.nodes.length,elements:m.elements.length},
  geometry:part.geometry&&JSON.stringify(part.geometry).length<=3000?part.geometry:undefined,
  groups:page(Object.keys(m.groups||{}),name=>name),
  materials:page(materials,([key,v])=>({key,E:v.E,nu:v.nu,rho:v.rho,card:v.catalog?.name})),
  activeCase:study.loadcase==null?'Part defaults':P.lookup(p.cases,study.loadcase).name,
  cases:page(p.cases.filter(c=>c.part===part.id),c=>({id:c.id,name:c.name,loads:c.loads.length,supports:c.supports.length})),
  loads:page(m.loads,condition),supports:page(m.supports,condition),gravity:m.gravity,
  loadUnits:'force N total, nodal N per node, pressure / traction MPa, moment N·mm',
  mappedPressure:!!study.options.pressureMaps,nextCursor:more?cursor+size:null}
 try{data.applied=expected(m,study,cursor,size)}catch(e){data.previewIssue=e.message}
 return data
}
const api={inspect,region}
if(node)module.exports=api
else globalThis.GFEMAgentRead=api
})()
