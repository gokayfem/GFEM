// Small-strain teaching example on a structured mesh of unit cubes. The densities
// are relaxed design variables, without print constraints or strength checks.
;(()=>{
'use strict'
function optimize({fraction=.4,iterations=12,fine=false}={}){
 const ny=fine?9:5,nz=ny,nx=2*ny,count=nx*ny*nz,mid=(ny-1)/2
 const index=(x,y,z)=>x+nx*(y+ny*z)
 const solid=i=>i%nx===0||i===index(nx-1,mid,mid)
 const corners=Array.from({length:8},(_,i)=>[i&1,(i>>1)&1,i>>2])

 // Integrate isotropic elasticity on [0,1]^3 using two Gauss points per axis.
 // Each block is lambda gradNi (gradNj)^T + mu gradNj (gradNi)^T
 // + mu I (gradNi dot gradNj), for E=1.
 function stiffness(){
  const nu=.3,mu=.5/(1+nu),lambda=2*mu*nu/(1-2*nu)
  const k=new Float64Array(24*24)
  for(const point of corners){
   const q=point.map(t=>.5+(t-.5)/Math.sqrt(3))
   const grad=corners.map(c=>{
    const f=c.map((t,i)=>t?q[i]:1-q[i])
    return c.map((t,i)=>(2*t-1)*f[(i+1)%3]*f[(i+2)%3])
   })
   for(let i=0;i<24;i++)for(let j=0;j<24;j++){
    const a=grad[Math.floor(i/3)],b=grad[Math.floor(j/3)],r=i%3,s=j%3
    const dot=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
    k[i*24+j]+=(lambda*a[r]*b[s]+mu*a[s]*b[r]+(r===s?mu*dot:0))/8
   }
  }
  return k
 }

 // Number nodes by cross-section to keep the band narrow. Negative indices
 // denote the eliminated, fully clamped x=0 face.
 const section=(ny+1)*(nz+1),size=3*nx*section
 const dof=(x,y,z)=>3*((x-1)*section+y*(nz+1)+z)
 const width=dof(2,1,1)+3
 function mesh(){
  const elements=[]
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   elements.push(corners.flatMap(([a,b,c])=>{
    const d=dof(x+a,y+b,z+c)
    return [d,d+1,d+2]
   }))
  }
  return elements
 }

 // In-place Cholesky on upper bands A[i,j] stored at i*width + (j-i).
 function solve(A,u){
  for(let i=0;i<size;i++){
   const base=i*width,n=Math.min(width,size-i)
   const pivot=Math.sqrt(A[base])
   if(!(pivot>0))throw Error('Topology: stiffness lost positive definiteness')
   A[base]=pivot
   u[i]/=pivot
   for(let j=1;j<n;j++){
    A[base+j]/=pivot
    u[i+j]-=A[base+j]*u[i]
   }
   for(let j=1;j<n;j++){
    const row=base+j*(width-1),v=A[base+j]
    for(let k=j;k<n;k++)A[row+k]-=v*A[base+k]
   }
  }
  for(let i=size-1;i>=0;i--){
   const base=i*width,n=Math.min(width,size-i)
   for(let j=1;j<n;j++)u[i]-=A[base+j]*u[i+j]
   u[i]/=A[base]
  }
 }

 function analyze(elements,k,A,rho){
  const floor=1e-4
  A.fill(0)
  for(let e=0;e<count;e++){
   const d=elements[e],E=floor+(1-floor)*rho[e]**3
   for(let i=0;i<24;i++){
    const row=d[i]
    if(row<0)continue
    for(let j=0;j<24;j++)if(d[j]>=row)
     A[row*width+d[j]-row]+=E*k[i*24+j]
   }
  }
  // Unit downward force spread over the central end voxel's four face nodes.
  const u=new Float64Array(size)
  const tip=[mid,mid+1].flatMap(y=>[mid,mid+1].map(z=>dof(nx,y,z)+2))
  for(const i of tip)u[i]=-.25
  solve(A,u)
  const compliance=tip.reduce((sum,i)=>sum-.25*u[i],0)
  const benefit=new Float64Array(count)
  let work=0
  for(let e=0;e<count;e++){
   const v=elements[e].map(i=>i<0?0:u[i])
   let energy=0
   for(let i=0;i<24;i++)for(let j=0;j<24;j++)
    energy+=v[i]*k[24*i+j]*v[j]
   work+=(floor+(1-floor)*rho[e]**3)*energy
   benefit[e]=3*(1-floor)*rho[e]**2*Math.max(0,energy)
  }
  if(!(compliance>0&&Math.abs(work-compliance)<1e-6*compliance))
   throw Error('Topology: internal and external work disagree')
  return {compliance,benefit}
 }

 // Symmetric density filter. Each free face neighbor gets 1/8, with the
 // remaining weight on the cell itself. This preserves volume, leaves passive
 // cells unchanged and makes the chain rule use the same operator.
 function filter(values){
  const out=values.slice()
  for(let i=0;i<count;i++){
   if(solid(i))continue
   for(const [step,length] of [[1,nx],[nx,ny],[nx*ny,nz]]){
    const j=i+step
    if(Math.floor(i/step)%length===length-1||solid(j))continue
    const delta=(values[j]-values[i])/8
    out[i]+=delta
    out[j]-=delta
   }
  }
  return out
 }

 // Optimality criteria update with move limit and a volume multiplier.
 function update(design,benefit,target){
  const next=new Float64Array(count)
  let low=0,high=Math.max(...benefit,1e-20)*2
  for(let pass=0;pass<64;pass++){
   const multiplier=(low+high)/2
   let volume=0
   for(let i=0;i<count;i++){
    const x=design[i],trial=x*Math.sqrt(Math.max(1e-20,benefit[i])/multiplier)
    next[i]=solid(i)?1:Math.max(.001,x-.2,Math.min(1,x+.2,trial))
    volume+=next[i]
   }
   if(Math.abs(volume-target)<1e-9)break
   if(volume>target)low=multiplier
   else high=multiplier
  }
  return next
 }

 if(!Number.isFinite(fraction)||fraction<.15||fraction>1)
  throw RangeError('Topology: fraction must be in [0.15, 1]')
 if(!Number.isInteger(iterations)||iterations<1||iterations>40)
  throw RangeError('Topology: iterations must be an integer from 1 to 40')
 const elements=mesh(),k=stiffness(),A=new Float64Array(size*width)
 const target=fraction*count,passive=ny*nz+1,history=[]
 let design=Float64Array.from(elements,(_,i)=>solid(i)?1:(target-passive)/(count-passive))
 for(let step=0;step<=iterations;step++){
  const rho=filter(design)
  const {compliance,benefit}=analyze(elements,k,A,rho)
  history.push(compliance)
  if(step===iterations)return {nx,ny,nz,density:Array.from(rho),history}
  design=update(design,filter(benefit),target)
 }
}
globalThis.PrintTopology={optimize}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintTopology
})()
