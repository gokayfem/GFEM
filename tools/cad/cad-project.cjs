'use strict'
// Local bridge from the assembly mesher to the same reader and project format as GFEM.
const fs=require('node:fs'),path=require('node:path')
const P=require('../../src/project/project'),L=require('../../src/mechanics/elements'),{readElements}=require('../../src/io/msh')
function convert(input,output,title,units){
 const raw=fs.readFileSync(input,'utf8'),model=readElements(raw)
 const meta=JSON.parse(raw.replaceAll('\r\n','\n').split('\n$Comments\n').at(-1).split('\n$EndComments')[0])
 const bodies=Object.keys(meta.bodies)
 if(!bodies.length||bodies.length!==Object.keys(model.materials).length||
    !bodies.every(b=>Object.hasOwn(model.materials,b)))throw Error('Missing or changed body names.')
 const exterior=Object.keys(meta.surfaces).filter(k=>meta.surfaces[k].bodies.length===1)
 if(!exterior.length||exterior.length!==Object.keys(model.groups).length||
    !exterior.every(k=>Object.hasOwn(model.groups,k)))throw Error('Missing or changed surface names.')
 if(meta.units!=='mm'||meta.nodes!==model.nodes.length||meta.tetrahedra!==model.elements.length)
  throw Error('Assembly metadata does not match mesh.')
 model.name=title
 const list=bodies.map(k=>{
  const v=meta.bodies[k]
  return k+(v.label?' ('+v.label.slice(0,90)+')':'')+' · '+Number(v.measure.toPrecision(7))+' mm³'
 })
 model.notes=['STEP · '+meta.source+' · input '+units+' · Gmsh '+meta.gmsh+' · target '+meta.size+' mm',
  'Shared faces are bonded. Material properties are placeholders. Assign supports and loads.',
  ...(meta.heal?['Healing tolerance '+meta.heal+' mm']:[]),...(model.notes?[model.notes]:[]),...list].join('\n')
 const p=P.empty(title)
 P.addModel(p,model)
 L.prepare(model)
 const text=JSON.stringify(p)
 P.parse(text)
 fs.writeFileSync(output,text,{flag:'wx'})
 return {bodies:bodies.length,groups:exterior.length,nodes:model.nodes.length,elements:model.elements.length,
  type:model.elements[0].type,bounds:[Math.min,Math.max].map(f=>[0,1,2].map(i=>f(...model.nodes.map(p=>p[i]))))}
}
if(require.main===module){
 try{
  const [file,out,title,units]=process.argv.slice(2)
  if(!file||!out||path.extname(out).toLowerCase()!=='.json')throw Error('Specify a mesh and a new JSON destination.')
  console.log(JSON.stringify(convert(file,out,title,units)))
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports=convert

