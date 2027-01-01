// Quarter-symmetry patch on a floor. All dimensions in mm, time in seconds.
function drivenBlock(n=100){
 const S=typeof module==='undefined'?Shapes:require('../mesh/shapes')
 const t=S.Hex8,nodes=t.nodes.map(a=>a.map(x=>5*(1+x))),ids=nodes.map((_,i)=>i)
 const supportFactors=Array.from({length:n+1},(_,i)=>.5*(1-Math.cos(i*Math.PI/n)))
 return {
  name:'Dynamic press', notes:'One 10 mm aluminium block element against a rigid plane. A smooth 0.05 mm stroke in 50 µs drives yielding. X and Y symmetry. The soft contact penalty allows measurable penetration. Refine before interpreting local stresses.',
  nodes,elements:[{type:'Hex8',nodes:ids}],
  props:{E:70000,nu:.32,rho:2.7e-9,plastic:{yield:160,H:2500}},
  groups:{Floor:[t.faceNodes[0]],Top:[t.faceNodes[5]]},
  obstacles:[{kind:'plane',group:'Floor',origin:[0,0,0],normal:[0,0,1],penalty:28000}],
  supports:[{nodes:ids.filter(i=>!nodes[i][0]),values:[0]},
   {nodes:ids.filter(i=>!nodes[i][1]),values:[null,0]},
   {group:'Top',values:[null,null,-.05]}],
  loads:[],transient:{dt:5e-5/n,supportFactors,factors:supportFactors.map(()=>0)}
 }
}
if(typeof module!=='undefined')module.exports=drivenBlock
