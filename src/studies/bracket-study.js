;(()=>{
'use strict'
const node=typeof module!=='undefined'
function add(doc){
 const P=node?require('../project/project'):GFEMProject
 const G=node?require('../mesh/mesh-tools'):GFEMMeshTools
 const cards=node?require('../../materials/freecad.json'):materialRecords.filter(c=>c.origin==='FreeCAD')
 const recipe=G.example(),m=G.create(recipe)
 for(const [body,name] of [['Base','Aluminum 6061-T6'],['Wall','CalculiX-Steel']]){
  const c=cards.find(c=>c.name===name)
  const {E,nu,rho}=c.props
  m.materials[body]={E,nu,rho,catalog:{name,source:c.source,origin:'FreeCAD',note:c.note,values:[E,nu,rho]}}
 }
 m.supports=[{group:'Base_Zmin',values:[0,0,0]}]
 m.loads=[{group:'Wall_Zmax',kind:'force',vector:[100,0,0]}]
 m.name='Bonded steel wall on an aluminum base'
 m.notes='Shared nodes bond the contact surface. The entire underside is fixed. No allowance for a joint or interface compliance.'
 m.solver='pcg'
 const id=P.addModel(doc,m,'structural',{},recipe)
 P.lookup(doc.studies,id).name='Combined end force and face pressure'
 const end=P.capture(doc,id,'End force')
 const side=P.capture(doc,id,'Side pressure')
 P.lookup(doc.cases,side).loads=[{group:'Wall_Xmax',kind:'pressure',value:.04}]
 ;(node?require('../project/case-combination'):GFEMCombination).add(doc,id,'Service',[
  {id:end,factor:1.5},{id:side,factor:1}
 ])
 return id
}
if(node)module.exports=add
else globalThis.bracketProject=add
})()
