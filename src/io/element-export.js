// Gmsh 2.2 ASCII results for an ElementLibrary solve. Connectivity is
// already in Gmsh order. Retain every midside, face and interior node.
// Physical groups distinguish formulations sharing the same topology.
;(()=>{
'use strict'
function elementMSH(model,solution){
 const S=typeof module!=='undefined'?require('../mesh/shapes'):globalThis.Shapes
 const line={dim:1,gmsh:1,nodes:[0,1]},point={dim:0,gmsh:15,nodes:[0]}
 const types={
  ...S,Hex8I:S.Hex8,Shell3:S.Tri3,Shell4:S.Quad4,Mem3:S.Tri3,Mem4:S.Quad4,
  Mem6:S.Tri6,Mem8:S.Quad8,Mem9:S.Quad9,
  Truss2:line,Truss3:{dim:1,gmsh:8,nodes:[0,1,2]},
  Beam2:line,BeamT2:line,Frame2:line,Bushing2:line,Spring2:line,Ground1:point
 }
 const {nodes,elements}=model,{U,R,f,results}=solution
 if(!solution.modal&&(!nodes.length||!elements.length||results.length!==elements.length||
    [U,R,f].some(a=>a.length!==nodes.length)))
  throw Error('Mesh and solution sizes do not match.')
 const out=['$MeshFormat','2.2 0 8','$EndMeshFormat']
 const groups=new Map()
 for(const {type,nodes:ids} of elements){
  if(!Object.hasOwn(types,type)||ids.length!==types[type].nodes.length||
     ids.some(i=>!Number.isInteger(i)||i<0||i>=nodes.length))
   throw Error('Unsupported element or invalid connectivity.')
  if(!groups.has(type))groups.set(type,groups.size+1)
 }
 out.push('$PhysicalNames',groups.size)
 for(const [type,id] of groups)out.push(types[type].dim+' '+id+' "'+type+'"')
 out.push('$EndPhysicalNames','$Nodes',nodes.length)
 function entry(id,v,n){
  if(v.length!==n||!v.every(Number.isFinite))throw Error('Invalid mesh coordinates or result values.')
  return (id+1)+' '+v.join(' ')
 }
 nodes.forEach((x,i)=>out.push(entry(i,x,3)))
 out.push('$EndNodes','$Elements',elements.length)
 elements.forEach(({type,nodes:ids},i)=>{
  const g=groups.get(type)
  out.push([i+1,types[type].gmsh,2,g,g,...ids.map(j=>j+1)].join(' '))
 })
 out.push('$EndElements')

 // One string tag (view name), one real tag (time) and three integer
 // tags (step, components per value, number of populated entries).
 function view(section,name,n,data,value){
  const lines=[]
  data.forEach((v,i)=>{
   const row=value(v)
   if(row!==null)lines.push(entry(i,row,n))
  })
  if(!lines.length)return
  out.push('$'+section,1,'"'+name+'"',1,0,3,0,n,lines.length,
    lines.join('\n'),'$End'+section)
 }
 if(solution.modal){
  solution.modal.modes.forEach(({frequency,U},i)=>{
   const tag='mode_'+(i+1)+'_'+frequency.toPrecision(6)+'_Hz_unit_modal_mass'
   if(U.length!==nodes.length)throw Error('Mesh and mode size do not match.')
   view('NodeData',tag+'_translation',3,U,x=>x.slice(0,3))
   if(U.some(x=>x.slice(3).some(v=>v!==0)))view('NodeData',tag+'_rotation',3,U,x=>x.slice(3))
  })
  return out.join('\n')+'\n'
 }
 for(const [data,linear,angular] of [
  [U,'displacement_mm','rotation_rad'],
  [R,'reaction_N','reaction_moment_N_mm'],
  [f,'applied_N','applied_moment_N_mm']
 ]){
  view('NodeData',linear,3,data,x=>x.slice(0,3))
  view('NodeData',angular,3,data,x=>x.slice(3,6))
 }
 // Elements such as springs have no stress samples. Omit these
 // entries entirely while retaining genuine zero-stress samples.
 view('ElementData','vm_peak_sample_MPa',1,results,x=>x.peak==null?null:[x.peak])
 view('ElementData','energy_N_mm',1,results,x=>[x.energy])
 return out.join('\n')+'\n'
}
if(typeof module!=='undefined')module.exports={elementMSH}
else globalThis.elementMSH=elementMSH
})()
