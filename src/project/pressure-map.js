// Convert pressure samples to work-equivalent loads on the reference mesh.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const library=()=>node?require('../mechanics/elements'):globalThis.ElementLibrary
const check=(ok,message)=>{if(!ok)throw Error('Pressure map: '+message)}

function integrate(X,{inds,nc},samples,forces){
 const shape=library().quadFace(nc,nc)
 for(const [r,s,t,w] of shape.quad){
  const N=shape.eval(r,s,t)
  const tangent=k=>[0,1,2].map(j=>inds.reduce((a,id,i)=>a+(X[id][j]-X[inds[0]][j])*N[i][k],0))
  const [a,b,c]=tangent(1),[d,e,f]=tangent(2)
  // Retain the Jacobian in the oriented area vector, including on warped faces.
  const normal=[b*f-c*e,c*d-a*f,a*e-b*d]
  check(Math.hypot(...normal)>0,'degenerate face.')
  const p=inds.reduce((v,id,i)=>v+N[i][0]*samples.get(id),0)
  inds.forEach((id,i)=>{
   if(!forces.has(id))forces.set(id,[0,0,0])
   const force=forces.get(id)
   for(let j=0;j<3;j++)force[j]-=w*N[i][0]*p*normal[j]
   check(force.every(Number.isFinite),'nonfinite nodal force.')
  })
 }
}

function compile(model,maps){
 check(Array.isArray(maps)&&maps.length,'expected a nonempty array of maps.')
 check(model&&!model.modal&&!model.steps&&!model.transient,'requires a static model.')
 const {X,bounds}=library().topology(model)
 const seen=new Set(),forces=new Map()
 for(const map of maps){
  check(map&&typeof map.group==='string'&&map.group.trim()&&Array.isArray(map.values)&&
   Object.keys(map).every(k=>k==='group'||k==='values'),'expected group and values only.')
  const {group,values}=map
  check(Object.hasOwn(model.groups||{},group)&&model.groups[group].length,'unknown or empty group '+group+'.')
  const required=new Set()
  const faces=model.groups[group].map(part=>{
   const key=part.slice().sort((a,b)=>a-b).join(',')
   const face=bounds.get(key)
   check(face,'expected complete exterior faces in '+group+'.')
   check(!seen.has(key),'duplicate face in '+group+'.')
   seen.add(key)
   check(face.e.t.dim===3&&[3,4].includes(face.nc)&&face.inds.length===face.nc,
    'only first-order solid triangle and quadrilateral faces are supported.')
   for(const id of face.inds)required.add(id)
   return face
  })
  const samples=new Map()
  for(const pair of values){
   check(Array.isArray(pair)&&pair.length===2&&Number.isInteger(pair[0])&&Number.isFinite(pair[1]),
    'expected [node ID, finite MPa] in '+group+'.')
   const [id,p]=pair
   check(required.has(id),'node '+id+' is outside '+group+'.')
   check(!samples.has(id),'duplicate node '+id+' in '+group+'.')
   samples.set(id,p)
  }
  for(const id of required)check(samples.has(id),'missing node '+id+' in '+group+'.')
  for(const face of faces)integrate(X,face,samples,forces)
 }
 const next=structuredClone(model)
 next.loads??=[]
 for(const [id,vector] of forces)next.loads.push({kind:'nodal',nodes:[id],vector})
 return next
}

function example(){
 const model=(node?require('../models/element-examples'):globalThis.elementExample)('Hex8')
 model.name='Signed pressure on a cantilever'
 model.notes='The four tip measurements vary bilinearly. Positive pressure acts inward.'
 model.loads=[]
 const values=model.groups.Tip[0].map(id=>{
  const [,y,z]=model.nodes[id]
  return [id,1+y/20+z/12+y*z/480]
 })
 return {model,options:{pressureMaps:[{group:'Tip',values}]}}
}
const api={compile,example}
if(node)module.exports=api
else globalThis.GFEMPressureMap=api
})()
