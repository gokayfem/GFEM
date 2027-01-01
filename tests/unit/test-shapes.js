'use strict'
const Shapes=require('../../src/mesh/shapes')
const assert=require('node:assert/strict')
const close=(x,y,tol=1e-12)=>assert(Math.abs(x-y)<tol,x+' != '+y)
const fac=n=>n===0?1:n*fac(n-1)
const line=k=>k%2?0:2/(k+1)
function integral(type,i,j,k){
 const triangle=fac(i)*fac(j)/fac(i+j+2)
 const square=line(i)*line(j)
 return {
  Tri:triangle,Quad:square,Tet:fac(i)*fac(j)*fac(k)/fac(i+j+k+3),
  Wedge:triangle*line(k),Hex:square*line(k),
  Pyramid:square*fac(i+j+2)*fac(k)/fac(i+j+k+3)
 }[type]
}
const physical=([x,y,z])=>[x+.03*x*y,y+.05*x*x,z+.04*y*z]
const sum=(v,f)=>v.reduce((s,x,i)=>s+f(x,i),0)
const interp=(basis,points,k=0)=>[0,1,2].map(j=>sum(basis,(a,i)=>a[k]*points[i][j]))
const dot=(a,b)=>sum(a,(x,j)=>x*b[j])
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
assert.equal(Object.keys(Shapes).length,16)
assert.equal(new Set(Object.values(Shapes).map(v=>v.gmsh)).size,16)
for(const [name,S] of Object.entries(Shapes)){
 const {nodes,quad,order,dim}=S
 const kind=name.replace(/[0-9]+$/,'')
 nodes.forEach((x,i)=>S.eval(...x).forEach((v,j)=>{
  close(v[0],+(i===j))
  assert(v.every(Number.isFinite))
 }))
 for(const [r,s,t,w] of quad){
  assert(w>0)
  const q=[r,s,t],D=S.eval(...q)
  close(sum(D,x=>x[0]),1)
  interp(D,nodes).forEach((x,i)=>close(x,q[i]))
  for(let k=0;k<3;k++){
   close(sum(D,x=>x[1+k]),0)
   interp(D,nodes,1+k).forEach((x,i)=>close(x,+(i===k&&k<dim)))
   const dq=1e-6
   const shift=h=>S.eval(...q.map((x,i)=>i===k?x+h:x))
   const a=shift(-dq),b=shift(dq)
   D.forEach((d,j)=>close(d[k+1],(b[j][0]-a[j][0])/(2*dq),1e-8))
  }
  if(order===2){
   const mapped=interp(D,nodes.map(physical))
   mapped.forEach((x,i)=>close(x,physical(q)[i]))
  }
 }
 // Exact reference volume, centroid and higher polynomial moments.
 const d=2*order+(kind==='Tet'&&order===2||['Hex','Pyramid','Quad'].includes(kind)?1:0)
 for(let i=0;i<=d;i++)for(let j=0;j<=d-i;j++)for(let k=0;k<=(dim===3?d-i-j:0);k++)
  close(sum(quad,([r,s,t,w])=>w*r**i*s**j*t**k),integral(kind,i,j,k))
 const middle=[0,1,2].map(k=>sum(nodes,a=>a[k])/nodes.length)
 // Trace functions and tangent derivatives must agree with those of
 // the matching standalone surface. Check every node, even off-face.
 S.faceNodes.forEach((ids,b)=>{
  const F=Shapes[(S.faces[b].length===3?'Tri':'Quad')+ids.length]
  const points=ids.map(i=>nodes[i])
  for(const q of F.quad){
   const N=F.eval(...q),p=interp(N,points)
   const u=interp(N,points,1),v=interp(N,points,2)
   const normal=cross(u,v)
   if(dim===3)assert(dot(normal,p.map((x,j)=>x-middle[j]))>0,name)
   else assert(normal[2]>0)
   S.eval(...p).forEach(([f,...grad],i)=>{
    const target=N[ids.indexOf(i)]||[0,0,0]
    close(f,target[0]);close(dot(grad,u),target[1]);close(dot(grad,v),target[2])
   })
  }
 })
}
console.log('All 16 reference elements passed basis, gradient, quadrature and trace checks')
