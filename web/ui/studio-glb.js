;(()=>{
'use strict'
function linear(hex){
 const c=parseInt(hex,16)/255
 return c<=.04045?c/12.92:((c+.055)/1.055)**2.4
}
function encode(scene,mesh){
 if(mesh.lines?.length||!mesh.triangles.length)throw Error('Sweep the curve into a surface before exporting GLB.')
 const roots=[],chunks=[]
 const doc={asset:{version:'2.0',generator:'GFEM'},scene:0,scenes:[{nodes:roots}],
  nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[]}
 let byteLength=0
 function attribute(data,bounds={}){
  const index=doc.accessors.length
  doc.bufferViews.push({buffer:0,byteOffset:byteLength,byteLength:data.byteLength,target:34962})
  doc.accessors.push({bufferView:index,componentType:5126,count:data.length/3,type:'VEC3',...bounds})
  chunks.push(data)
  byteLength+=data.byteLength
  return index
 }
 // Reuse viewport corner normals without smoothing across separate objects.
 const ranges=mesh.ranges||[{start:0,count:mesh.vertices.length,faceStart:0,faceCount:mesh.triangles.length}]
 ranges.forEach((range,i)=>{
  if(!range?.faceCount)return
  const {start,count,faceStart,faceCount}=range
  const vertices=mesh.vertices.slice(start,start+count)
  const gradients=mesh.gradients?.slice(start,start+count)
  const triangles=mesh.triangles.slice(faceStart,faceStart+faceCount).map(f=>f.map(v=>v-start))
  const cornerNormals=mesh.cornerNormals?.slice(faceStart,faceStart+faceCount)
  const {data}=globalThis.prepareGeometryView({vertices,triangles,gradients,cornerNormals})
  const positions=new Float32Array(faceCount*9),normals=new Float32Array(positions.length)
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
  let p=0,n=3
  for(const face of triangles)for(const v of face){
   // Millimetres to metres and Z-up to Y-up, preserving winding.
   const [x,y,z]=vertices[v]
   positions.set([x/1000,z/1000,-y/1000],p)
   normals.set([data[n],data[n+2],-data[n+1]],p)
   for(let k=0;k<3;k++){
    min[k]=Math.min(min[k],positions[p+k])
    max[k]=Math.max(max[k],positions[p+k])
   }
   p+=3
   n+=11
  }
  const obj=scene.objects?.[i],kind=obj?.recipe.kind
  const name=obj?.recipe.name||(kind?kind[0].toUpperCase()+kind.slice(1):'Object '+(i+1))
  const {color='#398db5',metallic=.1,roughness=.38}=mesh.faceStyles?.[faceStart]||obj?.material||{}
  const baseColorFactor=[...color.slice(1).match(/../g).map(linear),1]
  const index=roots.length
  roots.push(index)
  doc.nodes.push({name,mesh:index})
  doc.materials.push({name,doubleSided:true,pbrMetallicRoughness:{baseColorFactor,metallicFactor:metallic,roughnessFactor:roughness}})
  const attributes={POSITION:attribute(positions,{min,max}),NORMAL:attribute(normals)}
  doc.meshes.push({name,primitives:[{attributes,material:index}]})
 })
 doc.buffers.push({byteLength})
 const json=new TextEncoder().encode(JSON.stringify(doc))
 const pad=new Uint8Array((4-json.length%4)%4).fill(32)
 const length=json.length+pad.length
 const header=new Uint32Array([0x46546c67,2,28+length+byteLength,length,0x4e4f534a])
 const bin=new Uint32Array([byteLength,0x004e4942])
 return new Blob([header,json,pad,bin,...chunks],{type:'model/gltf-binary'})
}
globalThis.downloadStudioGLB=function(scene,mesh){
 const blob=encode(scene,mesh),a=document.createElement('a')
 a.download=((scene.name||'scene').replace(/[^\w.-]+/g,'-').slice(0,80)||'scene')+'.glb'
 const url=URL.createObjectURL(blob)
 a.href=url
 try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
})()
