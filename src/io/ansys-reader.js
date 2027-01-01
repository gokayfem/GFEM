// Extract only constant isotropic elastic inputs from Engineering Data MatML.
// Resolve IDs inside this document only. Never attach parsed nodes to the page.
;(()=>{
'use strict'
function readAnsysCards(text,filename){
 let context='Engineering Data'
 function check(ok,message){if(!ok)throw Error(context+': '+message)}
 check(typeof text==='string'&&text.trim(),'Expected XML text.')
 check(!/<!\s*(?:DOCTYPE|ENTITY)\b|<\?(?!xml\s)/i.test(text),'DTDs, entities and processing instructions are unsupported.')
 const doc=new DOMParser().parseFromString(text,'application/xml')
 check(!doc.querySelector('parsererror'),'Malformed XML.')
 check(doc.documentElement.nodeName==='EngineeringData','Expected an Ansys EngineeringData root.')
 const children=(node,key)=>Array.from(node.children).filter(c=>c.nodeName===key)
 function one(node,key){
  const a=children(node,key)
  check(a.length===1,'Expected one '+key+' in '+node.nodeName+'.')
  return a[0]
 }
 function value(node){
  check(!node.children.length&&node.textContent.trim(),'Expected plain text in '+node.nodeName+'.')
  return node.textContent.trim()
 }
 const nameOf=node=>value(one(node,'Name'))
 const root=one(one(doc.documentElement,'Materials'),'MatML_Doc')
 const metadata=one(root,'Metadata')
 function index(key){
  const map=new Map()
  for(const item of children(metadata,key)){
   const id=item.getAttribute('id')
   check(id&&!map.has(id),'Missing or duplicate '+key+' ID.')
   map.set(id,item)
  }
  return map
 }
 const properties=index('PropertyDetails'),parameters=index('ParameterDetails')
 function reference(node,key,index){
  const target=index.get(node.getAttribute(key))
  check(target,'Unknown '+key+' reference.')
  return target
 }
 function unit(node){
  const units=one(node,'Units')
  const parts=children(units,'Unit')
  check(parts.length&&parts.length===units.children.length&&!children(node,'Unitless').length,'Missing or unsupported units for '+nameOf(node)+'.')
  return parts.map(u=>{
   const power=u.getAttribute('power')??'1'
   check(/^-?\d+$/.test(power)&&u.children.length===1&&u.getAttributeNames().every(k=>k==='power'),'Unsupported unit scaling.')
   return nameOf(u)+(power==='1'?'':'^'+power)
  }).sort().join(' ')
 }
 function convert(n,definition,key){
  if(key==="Poisson's Ratio"){
   check(children(definition,'Unitless').length===1&&!children(definition,'Units').length,'Poisson ratio must be explicitly unitless.')
   return n
  }
  const u=unit(definition)
  if(key==='Temperature'){
   check(['C','K','°C'].includes(u),'Unsupported temperature units.')
   return n+' '+u
  }
  const divisors=key==='Density'?
   {'kg m^-3':1e12,'cm^-3 g':1e9,'mm^-3 tonne':1,'mm^-3 t':1,'kg mm^-3':1000}:
   {Pa:1e6,kPa:1000,MPa:1,GPa:.001,'N m^-2':1e6,'N mm^-2':1}
  check(Object.hasOwn(divisors,u),'Unsupported units for '+key+': '+u+'.')
  const result=n/divisors[u]
  check(Number.isFinite(result)&&result>0,key+' must be positive and finite.')
  return result
 }
 function extract(property,elastic){
  const fields=elastic?["Young's Modulus","Poisson's Ratio"]:['Density']
  const behavior=children(property,'Qualifier').filter(a=>a.getAttribute('name')==='Behavior')
  if(elastic)check(behavior.length===1&&value(behavior[0])==='Isotropic','Only explicitly isotropic elasticity is supported.')
  const result=new Map()
  for(const param of children(property,'ParameterValue')){
   const definition=reference(param,'parameter',parameters),key=nameOf(definition)
   const data=value(one(param,'Data'))
   if(key==='Options Variable'&&data==='Interpolation Options')continue
   const derived=elastic&&['Bulk Modulus','Shear Modulus'].includes(key)
   check(fields.includes(key)||key==='Temperature'||derived,'Unsupported field or dependency: '+key+'.')
   check(!result.has(key),'Duplicate '+key+'.')
   check(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(data)&&Number.isFinite(+data),
    key+' needs one finite constant. Tables and expressions are unsupported.')
   for(const q of children(param,'Qualifier')){
    if(q.getAttribute('name')==='Variable Type')check(value(q)===(key==='Temperature'?'Independent':'Dependent'),'Unsupported dependency on '+key+'.')
    if(q.getAttribute('name')==='Field Variable')check(key==='Temperature'&&value(q)==='Temperature','Unsupported field variable.')
   }
   result.set(key,derived?+data:convert(+data,definition,key))
  }
  for(const key of fields)check(result.has(key),'Missing '+key+'.')
  return result
 }
 const names=new Set(),cards=[]
 for(const material of children(root,'Material')){
  const bulk=one(material,'BulkDetails'),name=nameOf(bulk)
  context='Engineering Data ('+name+')'
  check(!names.has(name.toLowerCase()),'Duplicate material name.')
  names.add(name.toLowerCase())
  let elastic,density
  for(const property of children(bulk,'PropertyData')){
   const key=nameOf(reference(property,'property',properties))
   if(key==='Density'){
    check(!density,'Multiple density definitions.')
    density=extract(property,false)
   }else if(key==='Elasticity'||key==='Isotropic Elasticity'){
    check(!elastic,'Multiple elasticity definitions.')
    elastic=extract(property,true)
   }
  }
  check(elastic&&density,'Requires both isotropic Elasticity and Density.')
  const t=elastic.get('Temperature')
  check(t===density.get('Temperature'),'Elasticity and density need the same single temperature coordinate and unit.')
  const props={E:elastic.get("Young's Modulus"),nu:elastic.get("Poisson's Ratio"),rho:density.get('Density')}
  check(props.nu>-1&&props.nu<.5,'Poisson ratio must be between -1 and 0.5, exclusive.')
  cards.push({origin:'Personal',name,group:'Imported',source:filename,props,
   note:'Ansys Engineering Data. Extracted constant isotropic elasticity and density only. '+
    (t?'Single XML temperature coordinate: '+t+'. ':'')+
    'Strength, plasticity, thermal and other properties are excluded.'})
 }
 check(cards.length,'No Material records found.')
 return cards
}
globalThis.readAnsysCards=readAnsysCards
})()
