;(()=>{
'use strict'
// Connected shells in one source mesh may overlap. Treat each outward shell
// as a positive volume, then union before combining the objects.
function combine(kernel,inputs,operation,fill=false){
 const {Mesh64,Manifold}=kernel
 const owned=[]
 function own(m){
  owned.push(m)
  if(m.status()!=='NoError')throw Error('Solid operation failed: '+m.status())
  return m
 }
 function solid({vertices,triangles},outerOnly=false){
  const parents=vertices.map((_,i)=>i)
  function find(i){
   while(i!==parents[i])i=parents[i]=parents[parents[i]]
   return i
  }
  for(const [a,b,c] of triangles){
   const root=find(a)
   parents[find(b)]=root
   parents[find(c)]=root
  }
  const groups=new Map()
  for(const face of triangles){
   const id=find(face[0])
   if(!groups.has(id))groups.set(id,[])
   groups.get(id).push(face)
  }
  if(groups.size>512)throw Error('Simplify to at most 512 shells per object.')
  const shells=[]
  for(const faces of groups.values()){
   const map=new Map(),points=[],indices=[]
   for(const f of faces)for(const i of f){
    if(!map.has(i)){map.set(i,map.size);points.push(...vertices[i])}
    indices.push(map.get(i))
   }
   const m=own(new Manifold(new Mesh64({numProp:3,vertProperties:new Float64Array(points),triVerts:new Uint32Array(indices)})))
   if(outerOnly&&m.volume()<0)continue
   if(!(m.volume()>0))throw Error('Each shell needs a positive volume.')
   shells.push(m)
  }
  return shells.length===1?shells[0]:own(Manifold.union(shells))
 }
 try{
  if(!['union','difference','intersection'].includes(operation))throw Error('Choose a solid operation.')
  const parts=inputs.map(input=>solid(input))
  let result=parts.length===1?parts[0]:own(Manifold[operation](parts))
  if(!result.numTri())throw Error('The result is empty. Check placement and operand order.')
  if(result.numTri()>120000)throw Error('Over 120,000 triangles. Reduce detail first.')
  function exportMesh(result){
   const out=result.getMesh64()
   const triples=a=>Array.from({length:a.length/3},(_,i)=>[a[3*i],a[3*i+1],a[3*i+2]])
   return {kind:'mesh',vertices:triples(out.vertProperties),triangles:triples(out.triVerts)}
  }
  const mesh=exportMesh(result)
  return fill?exportMesh(solid(mesh,true)):mesh
 }finally{for(const m of owned.reverse())m.delete()}
}
if(typeof module!=='undefined')module.exports=combine
else globalThis.combineSolids=combine
})()
