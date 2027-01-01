// Consistent member inertia. Units mm, rad, s, rho in tonne/mm³.
;(()=>{
'use strict'
const shapes=typeof module!=='undefined'?require('../mesh/shapes'):globalThis.Shapes
const diff=(a,b)=>a.map((v,i)=>v-b[i])
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
function combine(rows,weights){
 const out=new Float64Array(rows[0].length)
 rows.forEach((row,i)=>{for(let j=0;j<out.length;j++)out[j]+=weights[i]*row[j]})
 return out
}
// Four-point Gauss on [0,1], exact for products of cubic velocities.
const rule=[[.3399810435848563,.6521451548625461],[.8611363115940526,.3478548451374538]]
 .flatMap(([r,w])=>[[(1-r)/2,w/2],[(1+r)/2,w/2]])
function beam(type,p,L,{A,Iy,Iz},[a,b],add){
 const shear=type==='BeamT2'
 for(const [s,w] of rule){
  const dm=p.rho*L*w,linear=[1-s,s]
  add(combine([a[0],b[0]],linear),dm*A)
  if(type!=='Frame2')add(combine([a[3],b[3]],linear),dm*(Iy+Iz))
  function bend(axis,rotation,sign,I){
   // Static Timoshenko interpolation with phi = 12 EI/(k GA L²).
   // phi=0 gives cubic Hermite. Classical EB neglects bending rotary inertia.
   const phi=shear?24*(1+(p.nu??.3))*I/((p.shear??5/6)*A*L*L):0
   const q=s*(1-s)/(1+phi),h=q*(2*s-1),c=sign*L/2
   const rows=[a[axis],b[axis],a[rotation],b[rotation]]
   add(combine(rows,[1-s-h,s+h,c*(s*(1-s)-h),-c*(s*(1-s)+h)]),dm*A)
   if(shear)add(combine(rows,[-6*q/L,6*q/L,sign*(1-s-3*q),sign*(s-3*q)]),dm*I)
  }
  bend(1,5,1,Iz)
  if(type!=='Frame2')bend(2,4,-1,Iy)
 }
}
function shell(p,X,axes,rows,add){
 const tri=X.length===3,t=p.thickness??1
 const xy=X.map(x=>axes.slice(0,2).map(a=>dot(diff(x,X[0]),a)))
 const cols=[0,1,2].map(k=>rows.map(r=>r[k]))
 // Director slopes (-theta_y,theta_x) carry t³/12 inertia. Drilling
 // about the normal is a stiffness stabilization only. M is singular
 // on these directions unless other elements or constraints remove them.
 const beta=[rows.map(r=>r[4].map(v=>-v)),rows.map(r=>r[3])]
 if(tri)for(let i=0;i<3;i++){
  // DKT midside director as in structural.js. Tangential slope uses
  // the edge Hermite derivative, normal slope uses linear interpolation.
  const j=(i+1)%3,d=diff(xy[j],xy[i])
  const avg=beta.map(col=>combine([col[i],col[j]],[.5,.5]))
  const delta=combine([cols[2][j],cols[2][i],...avg],[1,-1,-d[0],-d[1]])
  beta.forEach((col,k)=>col.push(combine([avg[k],delta],[1,1.5*d[k]/dot(d,d)])))
 }
 const shape=tri?shapes.Tri3:shapes.Quad4
 for(const [r,s,z,w] of (tri?shapes.Tri6:shape).quad){
  const values=shape.eval(r,s,z),N=values.map(v=>v[0])
  const grad=(k,j)=>values.reduce((v,a,i)=>v+a[k]*xy[i][j],0)
  const jac=grad(1,0)*grad(2,1)-grad(1,1)*grad(2,0)
  if(!(jac>0))throw Error('Invalid shell mass Jacobian.')
  const dm=p.rho*t*w*jac
  for(const col of cols)add(combine(col,N),dm)
  const directors=tri?shapes.Tri6.eval(r,s,z).map(v=>v[0]):N
  for(const col of beta)add(combine(col,directors),dm*t*t/12)
 }
}
function elementMemberMass({e,pr,ns,dofs,t,local},X){
 const name=e.type,d=dofs.length,n=d*ns.length,M=new Float64Array(n*n)
 if(!['Frame2','Beam2','BeamT2','Shell3','Shell4'].includes(name))throw Error('Unsupported member mass for '+name)
 if(!Number.isFinite(pr.rho)||pr.rho<0)throw Error('A finite nonnegative density rho (tonne/mm³) is required for '+name)
 if(!pr.rho)return M
 const x=ns.map(i=>X[i])
 // Standalone callers may only have topology. E cancels out of phi.
 const {axes,section}=local??t.make(x,{E:1,...pr})
 const rows=x.map((_,i)=>Array.from({length:6},(_,k)=>{
  const row=new Float64Array(n)
  dofs.forEach((q,j)=>{if((k<3)===(q<3))row[d*i+j]=axes[k%3][q%3]})
  return row
 }))
 function add(row,weight){
  for(let i=0;i<n;i++)if(row[i]!==0)for(let j=0;j<=i;j++)
   M[i*n+j]+=weight*row[i]*row[j]
 }
 if(name.startsWith('Shell'))shell(pr,x,axes,rows,add)
 else beam(name,pr,Math.hypot(...diff(x[1],x[0])),section,rows,add)
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
  if(!Number.isFinite(M[i*n+j]))throw Error('Nonfinite member mass.')
  M[j*n+i]=M[i*n+j]
 }
 return M
}
if(typeof module!=='undefined')module.exports=elementMemberMass
else globalThis.elementMemberMass=elementMemberMass
})()
