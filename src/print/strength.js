// Layer traction screen for fixed stresses [xx,yy,zz,xy,yz,xz] and allowables in MPa.
;(()=>{
'use strict'
// Reversing the plane normal preserves normal stress and shear magnitude.
const components={X:[0,3,5],Y:[1,3,4],Z:[2,4,5]}
function positive(x){return Number.isFinite(x)&&x>0}
function check(tensors,up,limits){
 if(typeof up!=='string'||!/^[-+][XYZ]$/.test(up))throw Error('Print strength: unknown up axis')
 if(!limits||!positive(limits.normal)||!positive(limits.shear))
  throw Error('Print strength: expected positive normal and shear allowables')
 if(!Array.isArray(tensors)||!tensors.length)throw Error('Print strength: missing stress samples')
 const [n,a,b]=components[up[1]],ratios=[]
 let index=0,ratio=-1,tension=0,shear=0
 for(let i=0;i<tensors.length;i++){
  const s=tensors[i]
  if(!(Array.isArray(s)||ArrayBuffer.isView(s))||s.length!==6)
   throw Error('Print strength: expected six stress components at sample '+i)
  for(let j=0;j<6;j++)if(!Number.isFinite(s[j]))
   throw Error('Print strength: invalid stress at sample '+i)
  const opening=Math.max(0,s[n]),sliding=Math.hypot(s[a],s[b])
  // Quadratic interaction expressed as a linear utilization ratio. Unity is the limit.
  const r=Math.hypot(opening/limits.normal,sliding/limits.shear)
  if(!Number.isFinite(r))throw Error('Print strength: ratio overflow at sample '+i)
  ratios.push(r)
  if(r>ratio){
   index=i
   ratio=r
   tension=opening
   shear=sliding
  }
 }
 return {index,ratio,tension,shear,ratios}
}
function rank(tensors,limits){
 return ['+X','+Y','+Z'].map(up=>({up,...check(tensors,up,limits)}))
  .sort((a,b)=>a.ratio-b.ratio)
}
globalThis.PrintStrength={check,rank}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintStrength
})()
