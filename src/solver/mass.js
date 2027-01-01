// Consistent translational inertia in tonne (mm, N, s).
;(()=>{
'use strict'
const shapes=typeof module!=='undefined'?require('../mesh/shapes'):globalThis.Shapes
const cache=new Map()
// The radius factor adds one polynomial degree on affine triangles.
// Degree five integrates both linear and quadratic axisymmetric triangles.
function triangleRule(){
 const q=[[1/3,1/3,0,.1125]]
 for(const [a,w] of [[.470142064105115,.066197076394253],[.101286507323456,.062969590272414]]){
  const b=1-2*a
  q.push([a,a,0,w],[b,a,0,w],[a,b,0,w])
 }
 return q
}
function samples(s,axis){
 const key=s.gmsh+(axis?'a':'')
 if(!cache.has(key)){
  const rule=axis&&s.corners===3?triangleRule():s.quad
  cache.set(key,rule.map(([r,t,z,w])=>[s.eval(r,t,z),w]))
 }
 return cache.get(key)
}
function positive(x,what){
 if(!(Number.isFinite(x)&&x>0))throw Error('Invalid '+what+' in element mass.')
 return x
}
function elementMass({ns,dofs,e,t,pr,mode},X){
 const name=e.type,n=ns.length,d=dofs.length,m=n*d,M=new Float64Array(m*m)
 if(name==='Spring2'||name==='Ground1'||name==='Bushing2')return M
 const bar=name==='Truss2'||name==='Truss3',mem=name.startsWith('Mem')
 if(!bar&&!mem&&!t.dim)throw Error('Unsupported element mass for '+name)
 const rho=pr.rho
 if(!Number.isFinite(rho)||rho<0)throw Error('A finite nonnegative density rho (tonne/mm³) is required for '+name)
 if(!rho)return M
 const x=ns.map(i=>X[i]),scalar=new Float64Array(n*n)
 if(bar){
  const L=Math.hypot(...x[0].map((v,i)=>v-x[1][i]))
  const mass=rho*positive(pr.area??100,'area')*positive(L,'length')
  // Node order is endpoints first, then midpoint.
  const coeff=n===2?[2,1,1,2]:[4,-1,2,-1,4,2,2,2,16]
  for(let i=0;i<coeff.length;i++)scalar[i]=mass*coeff[i]/(n===2?6:30)
 }else{
  const s=mem?shapes[(n===3||n===6?'Tri':'Quad')+n]:t
  const axis=mode===3
  const thickness=s.dim===2&&!axis?positive(pr.thickness??1,'thickness'):1
  if(axis&&x.some(p=>p[0]<0))throw Error('Negative axisymmetric radius.')
  for(const [N,w] of samples(s,axis)){
   let xr=0,yr=0,zr=0,xs=0,ys=0,zs=0,xt=0,yt=0,zt=0,r=0
   for(let i=0;i<n;i++){
    const [p,q,z]=x[i],[value,dr,ds,dt]=N[i]
    xr+=p*dr;yr+=q*dr;zr+=z*dr
    xs+=p*ds;ys+=q*ds;zs+=z*ds
    xt+=p*dt;yt+=q*dt;zt+=z*dt
    r+=p*value
   }
   const nx=yr*zs-zr*ys,ny=zr*xs-xr*zs,nz=xr*ys-yr*xs
   const jac=mem?Math.hypot(nx,ny,nz):s.dim===2?nz:nx*xt+ny*yt+nz*zt
   const dm=rho*w*positive(jac,'Jacobian')*(axis?2*Math.PI*positive(r,'radius'):thickness)
   for(let i=0;i<n;i++)for(let j=0;j<=i;j++)scalar[i*n+j]+=dm*N[i][0]*N[j][0]
  }
 }
 // Replicate each scalar entry on every global translation, including
 // directions normal to a membrane and transverse to a bar.
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
  const value=scalar[i*n+j]
  if(!Number.isFinite(value))throw Error('Nonfinite element mass.')
  for(let k=0;k<d;k++)M[(d*i+k)*m+d*j+k]=M[(d*j+k)*m+d*i+k]=value
 }
 return M
}
if(typeof module!=='undefined')module.exports=elementMass
else globalThis.elementMass=elementMass
})()

