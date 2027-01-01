;(()=>{
'use strict'
// Optional preparation for binary STL. Do not repair pre-existing intersections.
// Try at most two small, local insets on faces affected by float32 rounding.
function prepare(source,faces,intersections){
 const vertices=source.map(p=>p.map(Math.fround))
 const normals=source.map(()=>[0,0,0])
 for(const f of faces){
  const [a,b,c]=f.map(i=>source[i])
  const [x,y,z]=b.map((v,i)=>v-a[i]),[u,v,w]=c.map((v,i)=>v-a[i])
  const n=[y*w-z*v,z*u-x*w,x*v-y*u],h=Math.hypot(...n)
  for(const id of f)for(let j=0;j<3;j++)normals[id][j]+=n[j]/h
 }
 for(const step of [1e-5,2e-5]){
  const check=intersections.check({vertices,faces})
  if(!check.complete)throw Error(check.warning)
  if(!check.pairs)break
  const ids=new Set(check.badFaces.flatMap(i=>faces[i]))
  for(const id of ids){
   const n=normals[id],scale=step/(Math.hypot(...n)||1)
   vertices[id]=source[id].map((v,i)=>Math.fround(v-scale*n[i]))
  }
 }
 let deviation=0
 for(const [id,p] of vertices.entries())deviation=Math.max(deviation,Math.hypot(...p.map((v,i)=>v-source[id][i])))
 if(deviation>0.00003)throw Error('STL precision would move vertices by more than 0.00003 mm. Use JSON.')
 if(new Set(vertices.map(p=>p.join(','))).size!==vertices.length)throw Error('STL precision would weld distinct vertices. Use JSON.')
 return {vertices,deviation}
}
if(typeof module!=='undefined')module.exports=prepare
else globalThis.prepareFloatSolid=prepare
})()
