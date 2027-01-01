// Plane strain slice (1 mm along Y) of a half-symmetric indentation test.
// A positive base displacement presses the slab into a stationary rigid pin.
;(()=>{
'use strict'
function hertzModel(level=0){
 if(level!==0&&level!==1)throw Error('Use Hertz mesh level 0 or 1.')
 const count=level===0?20:40,h=1.6/count
 function graded(n){
  const a=Array.from({length:n+1},(_,i)=>i*h)
  let step=h
  while(a.at(-1)+1.5*step<40){
   a.push(a.at(-1)+step)
   step*=1.25
  }
  return [...a,40]
 }
 const x=graded(count),depth=graded(0)
 const nodes=[],elements=[],groups={Surface:[]},base=[],sym=[]
 const id=(i,j,k)=>2*(k*x.length+i)+j
 for(const [k,z] of depth.entries())for(const [i,r] of x.entries())for(let j=0;j<2;j++){
  if(!i)sym.push(nodes.length)
  if(k===depth.length-1)base.push(nodes.length)
  nodes.push([r,j,-z])
 }
 for(let k=1;k<depth.length;k++)for(let i=0;i<x.length-1;i++){
  const layer=t=>[id(i,0,t),id(i+1,0,t),id(i+1,1,t),id(i,1,t)]
  const top=layer(k-1)
  elements.push({type:'Hex8',nodes:[...layer(k),...top]})
  if(k===1&&i<count)groups.Surface.push(top)
 }
 return {
  name:'Hertz line contact '+(level?'fine':'coarse'),
  notes:'Half model, plane strain along Y. Raise the base by 0.02 mm against a fixed rigid cylinder. Double the base reaction for the full force per mm.',
  nodes,elements,groups,props:{E:10000,nu:.3},
  supports:[{nodes:sym,values:[0]},{nodes:nodes.map((_,i)=>i),values:[null,0]},{nodes:base,values:[null,null,.02]}],
  loads:[],contact:{method:'hard'},steps:{factors:[1]},
  obstacles:[{kind:'pin',group:'Surface',axis:[0,1,0],origin:[0,0,100],radius:100,penalty:1e6}]
 }
}
if(typeof module!=='undefined')module.exports=hertzModel
else globalThis.hertzModel=hertzModel
})()

