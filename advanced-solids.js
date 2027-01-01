// Reference-volume integration for standard displacement solids.
// Stress samples are [xx,yy,zz,xy,yz,xz,von Mises] in global axes.
;(()=>{
'use strict'
const D=Float64Array
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const determinant=f=>dot(f,cross(f.subarray(3),f.subarray(6)))
function point(t,X,[r,s,z,w],neo){
 const shape=t.eval(r,s,z),J=[new D(3),new D(3),new D(3)]
 // J rows are physical tangent vectors. Center coordinates for precision.
 for(let a=0;a<X.length;a++)for(let i=0;i<3;i++)for(let j=0;j<3;j++)
  J[i][j]+=shape[a][i+1]*(X[a][j]-X[0][j])
 const C=J.map((_,i)=>cross(J[(i+1)%3],J[(i+2)%3])),det=dot(J[0],C[0])
 if(!(det>0&&Number.isFinite(det)))throw Error('Invalid solid Jacobian.')
 // Each DOF contributes three entries to either row-major F or engineering strain.
 const rows=neo?[[0,1,2],[3,4,5],[6,7,8]]:[[0,3,5],[3,1,4],[5,4,2]]
 const B=[]
 for(const [,a,b,c] of shape){
  const g=[0,1,2].map(i=>(a*C[0][i]+b*C[1][i]+c*C[2][i])/det)
  for(const indices of rows)B.push({indices,g})
 }
 return {B,dv:w*det}
}
function sample(s){
 const [a,b,c,d,e,f]=s
 const vm=Math.sqrt(.5*((a-b)**2+(b-c)**2+(c-a)**2)+3*(d*d+e*e+f*f))
 return [a,b,c,d,e,f,vm]
}
function cauchy(P,F){
 const J=determinant(F)
 const sigma=(i,j)=>dot(P.subarray(3*i),F.subarray(3*j))/J
 return [sigma(0,0),sigma(1,1),sigma(2,2),sigma(0,1),sigma(1,2),sigma(0,2)]
}
function advancedSolid(rt,t,X,pr){
 const {E,nu=.3,eigen=0,plastic,orthotropic,hyperelastic:neo}=pr
 if(t.dim!==3||X.length!==t.nodes.length||pr.bbar||[plastic,orthotropic,neo].filter(Boolean).length!==1)
  throw Error('Expected one material on a standard 3D solid.')
 if(!orthotropic&&eigen!==0)throw Error('Nonlinear solids do not support eigenstrain.')
 const n=3*X.length,m=neo?9:6,points=t.quad.map(q=>point(t,X,q,neo))
 const volume=points.reduce((v,p)=>v+p.dv,0),props=orthotropic&&new D(orthotropic)
 const size=plastic?7*points.length:0
 function integrate(u,old,assemble){
  if(u.length!==n)throw Error('Invalid local displacement size.')
  if(old==null)old=new Array(size).fill(0)
  if(!Array.isArray(old)||old.length!==size||!old.every(Number.isFinite))throw Error('Invalid solid history.')
  const k=assemble&&new D(n*n),force=assemble&&new D(n),history=[],samples=[]
  const strain=new D(m),result=new D(neo?91:plastic?49:42),CB=new D(m)
  let energy=0,dissipation=0
  for(const {B,dv} of points){
   strain.fill(0)
   for(let i=0;i<n;i++){
    const {indices,g}=B[i]
    for(let a=0;a<3;a++)strain[indices[a]]+=u[i]*g[a]
   }
   let stress,C
   if(neo){
    strain[0]++;strain[4]++;strain[8]++
    rt.call('gfem_neo',new D([E,nu,...strain]),result)
    stress=result.subarray(1,10);C=result.subarray(10)
    energy+=dv*result[0]
    samples.push(sample(cauchy(stress,strain)))
   }else{
    if(plastic){
     const h=history.length,H=plastic.H??0
     const input=[E,nu,plastic.yield,H,...strain,...old.slice(h,h+7)]
     if(plastic.C!==undefined)input.push(plastic.C)
     rt.call('gfem_j2',new D(input),result)
     history.push(...result.subarray(42))
     for(let j=0;j<6;j++)strain[j]-=result[42+j]
     // Stored hardening energy and cumulative irreversible work.
     energy+=.5*dv*H*result[48]**2
     // Prager backstress X = (2C/3) ep. Half X:ep is recoverable.
     if(plastic.C)for(let j=0;j<6;j++)
      energy+=dv*(plastic.C/3)*(j<3?1:.5)*result[42+j]**2
     dissipation+=dv*plastic.yield*result[48]
    }else{
     for(let j=0;j<3;j++)strain[j]-=eigen
     rt.call('gfem_ortho',props,strain,result)
    }
    stress=result.subarray(0,6);C=result.subarray(6,42)
    for(let j=0;j<6;j++)energy+=.5*dv*strain[j]*stress[j]
    samples.push(sample(stress))
   }
   if(!assemble)continue
   // Internal force B^T stress and symmetric tangent B^T C B.
   for(let i=0;i<n;i++){
    const {indices:[a,b,c],g:[x,y,z]}=B[i]
    force[i]+=dv*(x*stress[a]+y*stress[b]+z*stress[c])
    for(let j=0;j<m;j++)CB[j]=dv*(x*C[m*j+a]+y*C[m*j+b]+z*C[m*j+c])
    for(let j=0;j<=i;j++){
     const {indices,g}=B[j]
     k[i*n+j]+=g[0]*CB[indices[0]]+g[1]*CB[indices[1]]+g[2]*CB[indices[2]]
    }
   }
  }
  if(assemble)for(let i=0;i<n;i++)for(let j=0;j<i;j++)k[j*n+i]=k[i*n+j]
  if(!Number.isFinite(energy)||!Number.isFinite(dissipation)||samples.some(s=>!s.every(Number.isFinite))||
     assemble&&(!force.every(Number.isFinite)||!k.every(Number.isFinite)))throw Error('Nonfinite solid response.')
  const output={samples,energy}
  if(plastic)output.dissipation=dissipation
  return {k,force,history,output}
 }
 const {k,force}=integrate(new D(n),null,true)
 const b=force.map(v=>-v)
 if(orthotropic)return {k,b,volume,recover:u=>integrate(u,null,false).output}
 return {k,b,volume,response:(u,old)=>integrate(u,old,true)}
}
if(typeof module!=='undefined')module.exports=advancedSolid
else globalThis.advancedSolid=advancedSolid
})()
