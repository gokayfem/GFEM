;(()=>{
'use strict'
const project=typeof module!=='undefined'?require('./surface-project'):globalThis.projectSurface

// Sample both directions. RMS weights each sampled vertex, unique edge
// midpoint and triangle centroid equally. The maximum is not a bound.
function surfaceDistance(sourceTriangles,remeshedMixed,closestSource=project(sourceTriangles)){
 const target={vertices:remeshedMixed.vertices,faces:[]}
 for(const f of remeshedMixed.faces){
  if(f.length===3)target.faces.push(f)
  else if(f.length===4)target.faces.push([f[0],f[1],f[2]],[f[0],f[2],f[3]])
  else throw new RangeError('Expected triangles or quads')
 }
 let max2=0,sum2=0,sampleCount=0
 function measure({vertices,faces},closest){
  const seen=new Set(),edges=new Set()
  function sample(p){
   const q=closest(p)
   const d2=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2
   max2=Math.max(max2,d2)
   sum2+=d2
   sampleCount++
  }
  // Limit queries on dense meshes and include both ends of the face list.
  const count=Math.min(faces.length,8192)
  for(let n=0;n<count;n++){
   const f=faces.length===count?faces[n]:faces[Math.round(n*(faces.length-1)/(count-1))]
   for(let k=0;k<3;k++){
    const i=f[k],j=f[(k+1)%3],a=vertices[i],b=vertices[j]
    if(!seen.has(i)){
     seen.add(i)
     sample(a)
    }
    const key=Math.min(i,j)*vertices.length+Math.max(i,j)
    if(!edges.has(key)){
     edges.add(key)
     sample([(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2])
    }
   }
   const a=vertices[f[0]],b=vertices[f[1]],c=vertices[f[2]]
   sample([(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3,(a[2]+b[2]+c[2])/3])
  }
 }
 measure(sourceTriangles,project(target))
 measure(target,closestSource)
 return {sampleMax:Math.sqrt(max2),sampleRms:Math.sqrt(sum2/sampleCount),sampleCount}
}
globalThis.surfaceDistance=surfaceDistance
if(typeof module!=='undefined')module.exports=surfaceDistance
})()
