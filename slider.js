// Rigid translating lower platen bonded to a uniform 10 mm elastic cube.
// No platen rotation. The tied nodes make individual Gauss forces nonunique.
;(()=>{
'use strict'
function sliderModel(){
 const drive=[0,.2,.6,1,.8,.5,0,-.6,-1]
 return {
  name:'Coulomb slider',
  notes:'Compress the cube by 0.1 mm, then pull the tied lower face diagonally and reverse. Normal force is 1000 N. Compare the resultant friction with the 300 N limit. Local pressure is indeterminate on this rigid platen.',
  nodes:[[0,0,0],[10,0,0],[10,10,0],[0,10,0],[0,0,10],[10,0,10],[10,10,10],[0,10,10]],
  elements:[{type:'Hex8',nodes:[0,1,2,3,4,5,6,7]}],props:{E:1000,nu:0},
  groups:{Platen:[[0,3,2,1]],Top:[[4,5,6,7]]},
  supports:[{group:'Top',values:[0,0,-.1]}],
  equations:[1,2,3].map(slave=>({kind:'tie',master:0,slave})),
  loads:[{kind:'force',group:'Platen',vector:[450,600,0]}],
  steps:{factors:drive.map(()=>1),loadFactors:[drive]},
  obstacles:[{kind:'plane',group:'Platen',origin:[0,0,0],normal:[0,0,1]}],
  contact:{method:'hard',friction:.3,tolerance:1e-8}
 }
}
if(typeof module!=='undefined')module.exports=sliderModel
else globalThis.sliderModel=sliderModel
})()
