// Compact exterior geometry, independent of the FE node numbering and analysis data.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
function elementSkin(model){
 const {topology}=node?require('../mechanics/elements'):globalThis.ElementLibrary
 const {X,cells,bounds}=topology(model)
 const vertices=[],faces=[],indices=new Map()
 function vertex(i){
  if(!indices.has(i)){
   indices.set(i,vertices.length)
   vertices.push(X[i].slice())
  }
  return indices.get(i)
 }
 function facet(inds,nc){
  const ids=inds.map(vertex)
  if(ids.length===nc)faces.push(ids)
  else if(nc===3){
   const [a,b,c,ab,bc,ca]=ids
   faces.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca])
  }else{
   let center=ids[8]
   if(center===undefined){
    // Eight-node serendipity shape functions evaluated at the face center.
    center=vertices.length
    vertices.push([0,1,2].map(d=>inds.reduce((s,i,j)=>s+X[i][d]*(j<4?-.25:.5),0)))
   }
   for(let j=0;j<4;j++)faces.push([ids[j],ids[4+j],center,ids[4+(j+3)%4]])
  }
  if(vertices.length>30000||faces.length>60000)throw Error('Surface size limit exceeded.')
 }
 // Continuum plane elements expose only edges in bounds. Use their full sheet.
 for(const {t,ns} of cells)if(t.dim===2)facet(t.faceNodes[0].map(i=>ns[i]),t.corners)
 for(const {inds,nc} of bounds.values())if(nc>=3)facet(inds,nc)
 if(!faces.length)throw Error('No exterior faces found. Use solid, plane, membrane or shell elements.')
 const mesh={name:model.name||'Element surface',vertices,faces}
 ;(node?require('./surface-topology'):globalThis.SurfaceTopology).analyze(mesh)
 return mesh
}
globalThis.elementSkin=elementSkin
if(node)module.exports=elementSkin
})()
