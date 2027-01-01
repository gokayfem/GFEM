'use strict'
const fs=require('node:fs'),F=require('../../src/mesh/mesh-tools'),P=require('../../src/project/project'),L=require('../../src/mechanics/elements')
try{
 const {geometry,translationMm,sourceVolumeMm3}=JSON.parse(fs.readFileSync(0,'utf8'))
 const model=F.create(geometry),project=P.empty(geometry.name)
 model.notes+=' Original STEP volume '+sourceVolumeMm3+' mm^3. Translation from STEP ['
  +translationMm.join(', ')+'] mm.'
 L.prepare(model)
 P.addModel(project,model,'structural',{},geometry)
 const text=JSON.stringify(project)
 P.parse(text)
 fs.writeFileSync(process.argv[2],text,{flag:'wx'})
 console.log(JSON.stringify({nodes:model.nodes.length,elements:model.elements.length,type:'Hex8'}))
}catch(error){console.error(error.message);process.exitCode=1}
