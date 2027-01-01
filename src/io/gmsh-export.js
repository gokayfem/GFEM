// Discrete, undeformed mesh in Gmsh 4.1 ASCII. Physical groups describe
// geometry only. Dimensions use the same millimeters as the GFEM model.
;(()=>{
'use strict'
const order=[0,1,3,2,4,5,7,6] // cyclic Quad4 rings on the two ends of each Hex8
function toGmsh(s,names){
 const {X,H,Q,split=Math.ceil(H.length/2)}=s.m
 if(!Array.isArray(names)||names.length!==6||new Set(names).size!==6||
   !Array.from(names).every(v=>typeof v==='string'&&v.trim()&&v.length<=255&&
      !/["\\\x00-\x1f]/.test(v)&&!Object.hasOwn(Object.prototype,v)&&v!=='prototype'))
  throw Error('Give the six surfaces distinct Gmsh group names.')
 const labels=[...names,'Region 1','Region 2']
 const facets=labels.map(()=>[]),owner=new Uint8Array(X.length)
 for(const q of Q)facets[q.side].push(q.nodes)
 H.forEach((h,i)=>{
  const group=i<split?6:7
  facets[group].push(order.map(j=>h[j]))
  for(const j of h)if(!owner[j])owner[j]=group+1
 })
 const groups=facets.map((f,i)=>i).filter(i=>facets[i].length)
 const dim=i=>i<6?2:3
 const lines=['$MeshFormat','4.1 0 8','$EndMeshFormat','$PhysicalNames',groups.length]
 for(const i of groups)lines.push(dim(i)+' '+(i+1)+' "'+labels[i]+'"')
 const surfaces=groups.filter(i=>i<6).length
 lines.push('$EndPhysicalNames','$Entities','0 0 '+surfaces+' '+(groups.length-surfaces))
 for(const i of groups){
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
  for(const cell of facets[i])for(const j of cell)for(let d=0;d<3;d++){
   low[d]=Math.min(low[d],X[j][d])
   high[d]=Math.max(high[d],X[j][d])
  }
  lines.push([i+1,...low,...high,1,i+1,0].join(' '))
 }
 // Preserve the narrow-band numbering. Nodes shared by regions belong to
 // the first incident volume, and appear just once in contiguous tag runs.
 const cuts=[0],nn=X.length,ne=H.length+Q.length
 for(let j=1;j<nn;j++)if(owner[j]!==owner[j-1])cuts.push(j)
 lines.push('$EndEntities','$Nodes',[cuts.length,nn,1,nn].join(' '))
 cuts.push(nn)
 for(let k=1;k<cuts.length;k++){
  const a=cuts[k-1],b=cuts[k]
  lines.push([3,owner[a],0,b-a].join(' '))
  for(let j=a;j<b;j++)lines.push(j+1)
  for(let j=a;j<b;j++)lines.push(X[j].join(' '))
 }
 lines.push('$EndNodes','$Elements',[groups.length,ne,1,ne].join(' '))
 let id=0
 for(const i of groups){
  lines.push([dim(i),i+1,i<6?3:5,facets[i].length].join(' '))
  for(const cell of facets[i])lines.push(++id+' '+cell.map(j=>j+1).join(' '))
 }
 lines.push('$EndElements','')
 return lines.join('\n')
}
if(typeof module!=='undefined')module.exports={toGmsh}
else globalThis.toGmsh=toGmsh
})()
