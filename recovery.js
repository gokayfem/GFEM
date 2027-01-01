// Display-only nodal stress recovery. Solver samples are never modified.
;(()=>{
'use strict'
// Shape coordinates in hex.blood: corner bits x,y,z run low to high,
// but Gauss point bits z,y,x run low to high. Extrapolate the trilinear
// tensor interpolant from ±1/sqrt(3) to ±1 in each natural coordinate.
const weights=Array.from({length:8},(_,a)=>Float64Array.from({length:8},(_,q)=>{
 let w=1
 for(let d=0;d<3;d++){
  const same=((a>>d)&1)===((q>>(2-d))&1)
  w*=.5*(1+(same?1:-1)*Math.sqrt(3))
 }
 return w
}))

// Components use the gfem_sample order and physical tensor shears.
function stressValue(v,field='vm'){
 switch(field){
  case 'xx':return v[0]
  case 'yy':return v[1]
  case 'zz':return v[2]
  case 'xy':return v[3]
  case 'yz':return v[4]
  case 'xz':return v[5]
  case 'vm':{
   const [xx,yy,zz,xy,yz,xz]=v
   return Math.sqrt(.5*((xx-yy)**2+(yy-zz)**2+(zz-xx)**2)+3*(xy**2+yz**2+xz**2))
  }
  case 's1':case 's2':case 's3':case 'tau':break
  default:throw Error('Unknown stress field '+field)
 }
 // Subtract the common diagonal offset for nearly hydrostatic stress.
 // Compute shear BEFORE adding the offset back to the principal values.
 let [a,b,c,d,e,f]=v
 const shift=Math.max(Math.abs(b-a),Math.abs(c-a))<.5*Math.abs(a)?a:0
 a-=shift;b-=shift;c-=shift
 const scale=Math.max(Math.abs(a),Math.abs(b),Math.abs(c),Math.abs(d),Math.abs(e),Math.abs(f))
 if(scale===0)return field==='tau'?0:shift
 a/=scale;b/=scale;c/=scale;d/=scale;e/=scale;f/=scale
 // Symmetric Jacobi rotations avoid cancellation at repeated roots.
 // After each rotation, cycle the coordinates xy -> yz -> zx.
 for(let sweep=0;sweep<8;sweep++){
  if(Math.max(Math.abs(d),Math.abs(e),Math.abs(f))<=Number.EPSILON)break
  for(let k=0;k<3;k++){
   if(d!==0){
    const h=(b-a)/2,r=Math.hypot(h,d)
    const t=d/(h<0?h-r:h+r),cos=1/Math.sqrt(1+t*t)
    a-=t*d;b+=t*d
    const next=cos*(e+t*f)
    f=cos*(f-t*e);e=next
   }
   const prev=a
   a=b;b=c;c=prev
   d=e;e=f;f=0
  }
 }
 const lo=Math.min(a,b,c),hi=Math.max(a,b,c)
 if(field==='tau')return ((hi-lo)/2)*scale
 const mid=Math.max(Math.min(a,b),Math.min(Math.max(a,b),c))
 return shift+scale*(field==='s1'?hi:field==='s2'?mid:lo)
}

function recover({m,samples},field='vm'){
 if(!samples||samples.length<64*m.H.length)throw Error('Missing Hex8 stress samples.')
 const groups=new Map()
 const nodes=m.H.map((h,e)=>{
  const key=JSON.stringify([m.regions?.[e],m.material[e]])
  let fields=groups.get(key)
  if(!fields){fields=new Map();groups.set(key,fields)}
  return h.map((id,a)=>{
   let v=fields.get(id)
   if(!v){v=new Float64Array(7);fields.set(id,v)}
   // Equal element contributions to each component. Slot 6 is the count.
   for(let q=0;q<8;q++){
    const b=64*e+8*q,w=weights[a][q]
    for(let k=0;k<6;k++)v[k]+=w*samples[b+k]
   }
   v[6]++
   return v
  })
 })
 // Apply the invariant after averaging the tensor. Recovered values
 // may exceed the sampled range, especially at restraints or sharp edges.
 for(const fields of groups.values())for(const v of fields.values()){
  // All supported scalar fields are positively homogeneous in the tensor.
  const value=stressValue(v,field)/v[6]
  if(!Number.isFinite(value))throw Error('Invalid recovered stress.')
  v[6]=value
 }
 return nodes.map(h=>h.map(v=>v[6]))
}
if(typeof module!=='undefined')module.exports={recover,stressValue}
else Object.assign(globalThis,{recover,stressValue})
})()

