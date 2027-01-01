// Consistent equivalent nodal loads for a resultant force and couple (N, N mm).
;(()=>{
'use strict'
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const diff=(a,b)=>a.map((v,j)=>v-b[j])
function check(ok,msg){if(!ok)throw Error('Remote load: '+msg)}
function triple(a){
 return Array.isArray(a)&&a.length===3&&[a[0],a[1],a[2]].every(Number.isFinite)
}

// Symmetric positive definite area inertia, solved by Cholesky factorization.
function solve(J,M){
 const scale=Math.max(J[0][0],J[1][1],J[2][2])
 for(let i=0;i<3;i++){
  for(let j=0;j<=i;j++){
   let v=J[i][j]
   for(let k=0;k<j;k++)v-=J[i][k]*J[j][k]
   if(i===j)check(v>1e-12*scale,'singular or ill-conditioned face inertia.')
   J[i][j]=i===j?Math.sqrt(v):v/J[j][j]
  }
  for(let j=0;j<i;j++)M[i]-=J[i][j]*M[j]
  M[i]/=J[i][i]
 }
 for(let i=2;i>=0;i--){
  for(let j=i+1;j<3;j++)M[i]-=J[j][i]*M[j]
  M[i]/=J[i][i]
 }
 return M
}

function remoteSurface(X,sides,load,forces,samples){
 check(load?.kind==='remote'&&load.linear===undefined,'expected a remote load without linear scaling.')
 const {vector:F,moment=[0,0,0],point}=load
 check(triple(F)&&triple(moment)&&(point===undefined||triple(point)),'vector, moment and point must be finite XYZ triples.')
 check(Array.isArray(sides)&&sides.length,'empty face group.')
 check(Array.isArray(X)&&Array.isArray(forces)&&forces.length===X.length,'invalid nodal arrays.')
 const rules=new Map(),patch=[],center=[0,0,0],result=new Map()
 let area=0,origin
 for(const {nc,inds,e} of sides){
  check(!e?.mode&&((nc===3&&[3,6].includes(inds.length))||(nc===4&&[4,8,9].includes(inds.length))),'requires 3D faces, not plane or axisymmetric edges.')
  check(new Set(inds).size===inds.length,'repeated face node.')
  for(const i of inds){
   check(Number.isInteger(i)&&i>=0&&i<X.length&&triple(X[i])&&triple(forces[i]),'invalid face node.')
   if(!result.has(i))result.set(i,forces[i].slice())
  }
  // Keep geometry relative to a patch node for translated meshes.
  origin??=X[inds[0]]
  const local=inds.map(i=>diff(X[i],origin)),n=inds.length
  if(!rules.has(n))rules.set(n,samples(nc,n))
  for(const [w,sh] of rules.get(n)){
   const at=k=>center.map((_,j)=>local.reduce((v,p,i)=>v+p[j]*sh[i][k],0))
   const x=at(0),da=w*Math.hypot(...cross(at(1),at(2)))
   check(da>0&&Number.isFinite(da),'degenerate loaded face.')
   patch.push({x,da,inds,sh})
   for(let j=0;j<3;j++)center[j]+=da*x[j]
   area+=da
  }
 }
 check(area>0&&Number.isFinite(area),'invalid patch area.')
 for(let j=0;j<3;j++)center[j]/=area
 const arm=point===undefined?[0,0,0]:diff(diff(point,origin),center)
 const M=cross(arm,F).map((v,j)=>v+moment[j])
 // J = integral (|r|² I - r rᵀ) dA. Only store the lower triangle.
 const J=[[0],[0,0],[0,0,0]]
 for(const q of patch){
  const [x,y,z]=q.r=diff(q.x,center),a=q.da
  J[0][0]+=a*(y*y+z*z)
  J[1][1]+=a*(x*x+z*z)
  J[2][2]+=a*(x*x+y*y)
  J[1][0]-=a*x*y
  J[2][0]-=a*x*z
  J[2][1]-=a*y*z
 }
 const omega=solve(J,M)
 for(const {r,da,inds,sh} of patch){
  const t=cross(omega,r).map((v,j)=>v+F[j]/area)
  for(let i=0;i<inds.length;i++){
   const f=result.get(inds[i])
   for(let j=0;j<3;j++)f[j]+=da*sh[i][0]*t[j]
  }
 }
 for(const f of result.values())check(triple(f),'non-finite nodal force.')
 for(const [i,f] of result)for(let j=0;j<3;j++)forces[i][j]=f[j]
 return area
}
if(typeof module!=='undefined')module.exports=remoteSurface
else globalThis.remoteSurface=remoteSurface
})()
