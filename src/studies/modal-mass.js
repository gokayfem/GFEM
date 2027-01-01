;(()=>{
'use strict'
const Z=n=>new Float64Array(n)
const order=[0,1,3,2,4,5,7,6]
function inverse(A){
 const [a,b,c,,d,e,,,f]=A
 const x=d*f-e*e,y=c*e-b*f,z=b*e-c*d,det=a*x+b*y+c*z
 if(!(det>0&&Number.isFinite(det)))throw Error('Invalid Hex8I internal compliance.')
 return [x,y,z,y,a*f-c*c,b*c-a*e,z,b*c-a*e,a*d-b*b].map(v=>v/det)
}
// Retain the common Gauss displacement shift relative to static recovery.
// This choice of coordinates makes the stiffness block diagonal.
function augment(ctx){
 const {cells,X,rt,m}=ctx
 if(ctx.T||m.inertia||cells.some(c=>c.e.type!=='Hex8I'||!(c.pr.rho>0)))
  throw Error('Dynamic Hex8I mass requires only positive-density Hex8I cells, Cartesian supports and no point inertia.')
 const n=ctx.n+3*cells.length,fixed=new Uint32Array(n),mass=[]
 fixed.set(ctx.fixed)
 const expanded=cells.map((cell,id)=>{
  const {ns,pr:{E,nu=.3},local}=cell
  const x=ns.map(i=>X[i]),g=Z(425)
  const size=Math.max(...x.flatMap(p=>p.map((v,d)=>Math.abs(v-x[0][d]))))
  for(let i=0;i<8;i++)for(let d=0;d<3;d++){
   let delta=x[order[i]][d]-x[0][d]
   for(const bit of [1,2,4])if(i&bit)delta-=x[order[bit]][d]-x[0][d]
   if(Math.abs(delta)>1e-10*size)throw Error('Dynamic Hex8I mass requires affine bricks.')
  }
  rt.call('gfem_build_i',new Float64Array(x.flat()),new Uint32Array(order),
   new Float64Array([E,nu,0,0]),Z(576),Z(0),Z(24),g)
  const V=8*g[24],mu=E/(2*(1+nu)),S=Z(9),P=Z(81)
  for(let a=0;a<3;a++){
   const grad=g.slice(200+3*a,203+3*a).map(v=>v/g[24])
   const norm2=grad.reduce((s,v)=>s+v*v,0)
   for(let i=0;i<3;i++){
    // S = H Kaa^-1 H^T. Gauss sign orthogonality decouples axes.
    for(let j=0;j<3;j++)S[3*i+j]+=((i===j?1:0)-grad[i]*grad[j]/(2*(1-nu)*norm2))/(12*V*mu*norm2)
    for(let j=0;j<24;j++)P[27*i+3*order[Math.floor(j/3)]+j%3]+=Math.sqrt(3)/6*g[209+24*(3*a+i)+j]
   }
  }
  const K=inverse(S),k=Z(729),M=Z(729),B=ctx.mass[id]
  for(let i=0;i<3;i++){
   P[27*i+24+i]=1
   for(let j=0;j<3;j++)k[27*(24+i)+24+j]=K[3*i+j]
  }
  // Integrate the shifted trilinear interpolation.
  const w=cell.pr.rho*V
  for(let i=0;i<27;i++)for(let j=0;j<=i;j++){
   let v=0
   if(i<24){
    k[i*27+j]=k[j*27+i]=local.k[i*24+j]
    v=B[i*24+j]
   }
   if(i<24)v+=w/8*P[(i%3)*27+j]
   if(j<24)v+=w/8*P[(j%3)*27+i]
   for(let d=0;d<3;d++)v+=w*P[27*d+i]*P[27*d+j]
   M[27*i+j]=M[27*j+i]=v
  }
  mass.push(M)
  const a=ctx.n+3*id
  return {...cell,local:{k},h:[...cell.h,a,a+1,a+2]}
 })
 const next={...ctx,cells:expanded,mass,n,fixed,d:Z(n),m:{...m,solver:'sparse'}}
 const system=typeof module!=='undefined'?require('../solver/system'):globalThis.mechanicalSystem
 return Object.assign(next,system(next))
}
if(typeof module!=='undefined')module.exports=augment
else globalThis.GFEMModalMass=augment
})()
