// Transversely isotropic layers. All elastic and shear moduli are in MPa.
;(()=>{
'use strict'
function card({plane,normal,nu,nuThrough,shear,up}={}){
 if(typeof up!=='string'||!/^[-+][XYZ]$/.test(up))throw Error('Print orthotropy: unknown up axis')
 if(![plane,normal,shear].every(x=>Number.isFinite(x)&&x>0))
  throw Error('Print orthotropy: expected positive finite moduli in MPa')
 if(![nu,nuThrough].every(Number.isFinite))throw Error('Print orthotropy: invalid Poisson ratio')
 // nuThrough measures normal contraction under in-plane loading.
 // Reversing the loading and contraction axes preserves nu_ij / E_i.
 const reverse=nuThrough*(normal/plane),g=plane/(2*(1+nu))
 // Permute properties into global axes. Reversing the layer normal has no effect.
 // Blood expects E1 E2 E3 nu12 nu23 nu13 G12 G23 G13 then a row-major frame.
 const p=up[1]==='X'?[normal,plane,plane,reverse,nu,reverse,shear,g,shear]:
         up[1]==='Y'?[plane,normal,plane,nuThrough,reverse,nu,shear,shear,g]:
                     [plane,plane,normal,nu,nuThrough,nuThrough,g,shear,shear]
 // Match the scaled compliance Cholesky pivots in native/ortho.blood.
 const [a,b,c]=p.slice(0,3).map(Math.sqrt)
 const x=p[3]*(b/a),y=p[4]*(c/b),z=p[5]*(c/a)
 const pivot=1-x*x,w=(y+z*x)/Math.sqrt(pivot)
 if(!(p.every(Number.isFinite)&&g>0&&pivot>1e-14&&1-z*z-w*w>1e-14))
  throw Error('Print orthotropy: compliance must be positive definite')
 return [...p,1,0,0,0,1,0,0,0,1]
}
globalThis.PrintOrthotropic={card}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintOrthotropic
})()
