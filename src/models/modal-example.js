// Steel cantilever, 120 x 24 x 16 mm. Gmsh corner numbering.
;(()=>{
'use strict'
function modalBeam(nx=8){
 const nodes=[],elements=[]
 for(let i=0;i<=nx;i++){
  for(const z of [-8,8])for(const y of [-12,12])nodes.push([120*i/nx,y,z])
  if(i<nx)elements.push({type:'Hex8',nodes:[0,4,5,1,2,6,7,3].map(j=>j+4*i)})
 }
 return {name:'Cantilever · natural frequencies',
  notes:'Steel cantilever clamped at the left face. Compare standard and enhanced bricks. Coarse standard bricks can overestimate bending frequencies.',
  nodes,elements,groups:{Root:[[0,2,3,1]]},props:{E:210000,nu:.3,rho:7.85e-9},
  supports:[{group:'Root',values:[0,0,0]}],loads:[],modal:{count:6}}
}
if(typeof module!=='undefined')module.exports=modalBeam
else globalThis.modalBeam=modalBeam
})()
