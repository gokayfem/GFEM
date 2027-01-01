;(()=>{
'use strict'
const maxBytes=32*1024*1024
const objOptions={geometry:true}
function readSurface(source,name,warnings){
 let count=0
 for(const match of source.matchAll(/^[ \t]*f(?=\s)/gm))
  if(++count>120000)throw Error('OBJ exceeds 120,000 faces.')
 const obj=surfaceIO.readOBJ(source,objOptions)
 if(obj.warnings)warnings.push(...obj.warnings)
 // Use the shell importer to select a valid diagonal for concave or warped quads.
 const {nodes,elements}=surfaceIO.asShell(obj,objOptions)
 const triangles=[]
 for(const {nodes:f} of elements){
  triangles.push(f.slice(0,3))
  if(f.length===4)triangles.push([f[0],f[2],f[3]])
  if(triangles.length>120000)throw Error('OBJ exceeds 120,000 triangles.')
 }
 return {kind:'mesh',name,vertices:nodes,triangles}
}
async function read(file,warnings=[]){
 if(!file||!file.size||file.size>maxBytes)throw Error('Choose a nonempty file up to 32 MiB.')
 const name=file.name.replace(/\.[^.]*$/,'').slice(0,120)
 let recipe
 if(/\.json$/i.test(file.name))recipe=JSON.parse(await file.text())
 else if(/\.obj$/i.test(file.name))recipe=readSurface(await file.text(),name,warnings)
 else if(/\.stl$/i.test(file.name)){
  const {vertices,faces}=PrintSTL.read(new Uint8Array(await file.arrayBuffer()))
  recipe={kind:'mesh',name,vertices,triangles:faces}
 }else throw Error('Choose a JSON recipe, OBJ surface or STL file.')
 GFEMGeometry.build(recipe)
 return recipe
}
function checkSolid(surface){
 const audit=PrintAudit.check(surface)
 if(!audit.ok)throw Error(audit.errors.join(' '))
 const check=PrintIntersections.check(surface)
 if(!check.complete)throw Error(check.warning)
 if(check.pairs)throw Error('STL export blocked by '+check.pairs+' intersecting triangle pairs.')
}
function writeSTL(surface){
 checkSolid(surface)
 // STL welds coincident vertices and rounds coordinates to float32.
 const bytes=PrintSTL.write(surface),decoded=PrintSTL.read(bytes)
 if(decoded.vertices.length!==surface.vertices.length)throw Error('STL would lose vertices. Save as JSON instead.')
 checkSolid(decoded)
 return bytes
}
function download(recipe,mesh,format){
 const name=recipe.name||recipe.kind
 const surface={name,vertices:mesh.vertices,faces:mesh.triangles}
 let blob
 if(format==='json')blob=new Blob([JSON.stringify(recipe,null,['scene','mesh'].includes(recipe.kind)?0:2)],{type:'application/json'})
 else if(format==='obj'){
  const obj=mesh.lines?['# GFEM curve',...mesh.vertices.map(v=>'v '+v.join(' ')),
   ...mesh.lines.map(([a,b])=>'l '+(a+1)+' '+(b+1)),''].join('\n'):surfaceIO.writeOBJ(surface,objOptions)
  blob=new Blob([obj],{type:'text/plain'})
 }else if(format==='stl')blob=new Blob([writeSTL(surface)],{type:'model/stl'})
 else throw Error('Choose JSON, OBJ or STL.')
 if(blob.size>maxBytes)throw Error('Export exceeds 32 MiB.')
 const a=document.createElement('a')
 a.download=(name.replace(/[^\w.-]+/g,'-').slice(0,80)||'geometry')+'.'+format
 const url=URL.createObjectURL(blob)
 a.href=url
 try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
globalThis.GFEMGeoIO={read,download}
})()
