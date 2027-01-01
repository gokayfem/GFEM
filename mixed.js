// Hex27 displacement with four discontinuous pressure DOFs per element.
// Small strain, constant isotropic properties, uniform scalar eigenstrain.
// Pressure is positive in compression and linear in parent coordinates.
// Condensation requires finite bulk modulus. Near nu=1/2 the condensed
// matrix can still be ill-conditioned. Incompressibility holds weakly
// in the pressure space only. Quadrature is approximate on warped cells.
;(()=>{
'use strict'
const D=Float64Array
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0)
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
function point(t,X,[r,s,z,w]){
 const shape=t.eval(r,s,z),J=[new D(3),new D(3),new D(3)]
 for(let a=0;a<X.length;a++)for(let i=0;i<3;i++)for(let j=0;j<3;j++)
  J[i][j]+=shape[a][i+1]*(X[a][j]-X[0][j])
 const C=J.map((_,i)=>cross(J[(i+1)%3],J[(i+2)%3])),det=dot(J[0],C[0])
 if(!(det>0&&Number.isFinite(det)))throw Error('Invalid mixed brick Jacobian.')
 const g=shape.map(([,a,b,c])=>[0,1,2].map(i=>(a*C[0][i]+b*C[1][i]+c*C[2][i])/det))
 return {g,h:[1,r,s,z],dv:w*det}
}
// Factor the pressure Gram matrix M=L L^T in place.
function factor(M){
 for(let i=0;i<4;i++)for(let j=0;j<=i;j++){
  let a=M[i][j]
  for(let l=0;l<j;l++)a-=M[i][l]*M[j][l]
  if(i===j&&!(a>0))throw Error('Singular pressure block.')
  M[i][j]=i===j?Math.sqrt(a):a/M[j][j]
 }
}
function mixedBrick(rt,t,X,pr){
 const {E,nu=.3,eigen=0}=pr
 if(t.gmsh!==12||X.length!==27||pr.bbar||pr.plastic||pr.hyperelastic||pr.orthotropic)
  throw Error('Mixed pressure requires an isotropic Hex27.')
 const mu=E/(2*(1+nu)),bulk=E/(3*(1-2*nu))
 if(!(E>0&&nu> -1&&nu<.5&&[mu,bulk,eigen].every(Number.isFinite)))throw Error('Invalid mixed brick material.')
 const n=81,k=new D(n*n),b=new D(n),points=t.quad.map(q=>point(t,X,q))
 const M=Array.from({length:4},()=>new D(4)),G=Array.from({length:n},()=>new D(4))
 let volume=0
 for(const {g,h,dv} of points){
  volume+=dv
  for(let i=0;i<4;i++)for(let j=0;j<=i;j++)M[i][j]+=dv*h[i]*h[j]
  for(let i=0;i<n;i++){
   const a=g[Math.floor(i/3)],r=i%3
   for(let l=0;l<4;l++)G[i][l]+=dv*h[l]*a[r]
   // 2 mu dev(sym grad Ni) : dev(sym grad Nj)
   for(let j=0;j<=i;j++){
    const c=g[Math.floor(j/3)],s=j%3
    k[n*i+j]+=mu*dv*((r===s?dot(a,c):0)+a[s]*c[r]-2/3*a[r]*c[s])
   }
  }
 }
 // G_i = integral h div Ni. Solve for W_i=L^-1 G_i.
 // Uniform thermal dilatation lies entirely in the constant mode.
 factor(M)
 for(let i=0;i<n;i++){
  const v=G[i]
  b[i]=3*bulk*eigen*v[0]
  for(let j=0;j<4;j++){
   for(let l=0;l<j;l++)v[j]-=M[j][l]*v[l]
   v[j]/=M[j][j]
  }
  for(let j=0;j<=i;j++)k[j*n+i]=k[i*n+j]+=bulk*dot(v,G[j])
 }
 if(!k.every(Number.isFinite)||!b.every(Number.isFinite))throw Error('Nonfinite mixed brick stiffness or load.')
 function recover(u){
  if(u.length!==n||!u.every(Number.isFinite))throw Error('Invalid mixed brick displacement.')
  // p=bulk*(3 eigen e0 - L^-T W u)
  const pressure=[0,0,0,0]
  for(let l=3;l>=0;l--){
   let v=0
   for(let i=0;i<n;i++)v-=G[i][l]*u[i]
   for(let j=l+1;j<4;j++)v-=M[j][l]*pressure[j]
   pressure[l]=v/M[l][l]
  }
  pressure[0]+=3*eigen
  for(let l=0;l<4;l++)pressure[l]*=bulk
  let energy=0
  const samples=points.map(({g,h,dv})=>{
   const p=dot(h,pressure),A=new D(9)
   for(let i=0;i<n;i++)for(let j=0;j<3;j++)A[3*(i%3)+j]+=u[i]*g[Math.floor(i/3)][j]
   const m=(A[0]+A[4]+A[8])/3
   const a=2*mu*(A[0]-m),b=2*mu*(A[4]-m),c=2*mu*(A[8]-m)
   const d=mu*(A[1]+A[3]),e=mu*(A[5]+A[7]),f=mu*(A[2]+A[6])
   const ss=a*a+b*b+c*c+2*(d*d+e*e+f*f)
   energy+=dv*(ss/(4*mu)+p*p/(2*bulk))
   return [a-p,b-p,c-p,d,e,f,Math.sqrt(1.5*ss)]
  })
  if(!Number.isFinite(energy))throw Error('Nonfinite mixed brick response.')
  return {pressure,energy,samples}
 }
 return {k,b,volume,recover}
}
if(typeof module!=='undefined')module.exports=mixedBrick
else globalThis.mixedBrick=mixedBrick
})()
