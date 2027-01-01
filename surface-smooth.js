;(()=>{
'use strict'
const {analyze}=typeof module!=='undefined'?require('./surface-topology'):SurfaceTopology
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]

// Signed version of the shape score. Project every corner Jacobian onto
// the same area normal used by the topology check, including warped quads.
function shape(X,f,i=-1,p){
 const a=f[0]===i?p:X[f[0]],b=f[1]===i?p:X[f[1]],c=f[2]===i?p:X[f[2]]
 const u=sub(b,a),v=sub(c,b),first=cross(u,v)
 const size=dot(u,u)+dot(v,v)
 if(f.length===3){
  const w=sub(a,c),len=Math.hypot(first[0],first[1],first[2])
  return {normal:[first[0]/len,first[1]/len,first[2]/len],q:2*Math.sqrt(3)*len/(size+dot(w,w))}
 }
 const d=f[3]===i?p:X[f[3]],w=sub(d,c),t=sub(a,d),third=cross(w,t)
 const x=first[0]+third[0],y=first[1]+third[1],z=first[2]+third[2]
 const len=Math.hypot(x,y,z),normal=[x/len,y/len,z/len]
 const worst=Math.min(dot(first,normal),dot(cross(v,w),normal),dot(third,normal),dot(cross(t,u),normal))
 return {normal,q:4*worst/(size+dot(w,w)+dot(t,t))}
}
function smoothSurface(mesh,closest,crease,first=Infinity){
 const {vertices:X,faces}=mesh,incident=X.map(()=>[])
 const state=faces.map((f,k)=>{
  for(const i of f)incident[i].push(k)
  return shape(X,f)
 })
 function move(i,p,projecting){
  const next=[]
  let before=1,after=1,gain=0
  for(const k of incident[i]){
   const a=state[k],b=shape(X,faces[k],i,p)
   if(!(dot(a.normal,b.normal)>.8 && b.q>=Math.min(.25,.85*a.q) && b.q>0))return false
   before=Math.min(before,a.q)
   after=Math.min(after,b.q)
   gain+=1/a.q-1/b.q
   next.push(b)
  }
  // Penalize slivers more than regular faces, while protecting the worst cell.
  if(!projecting && (after<.99*before || gain<=0))return false
  X[i]=p
  incident[i].forEach((k,j)=>state[k]=next[j])
  return true
 }
 for(let i=first;i<X.length;i++){
  const x=X[i],p=closest(x)
  if(move(i,p,true))continue
  for(const t of [.5,.25,.125,.0625])
   if(move(i,x.map((v,d)=>v+t*(p[d]-v)),true))break
 }
 const {csr,ids,flags,normals}=analyze(mesh,crease)
 for(let pass=0;pass<4;pass++)for(let i=0;i<X.length;i++){
  if(flags[i])continue
  const x=X[i],n=normals.subarray(3*i,3*i+3),delta=[0,0,0]
  for(let j=csr[i];j<csr[i+1];j++){
   const y=X[ids[j]]
   for(let d=0;d<3;d++)delta[d]+=y[d]-x[d]
  }
  const h=dot(delta,n),degree=csr[i+1]-csr[i]
  for(const t of [.65,.3,.1]){
   const p=closest(x.map((v,d)=>v+t*(delta[d]-h*n[d])/degree))
   if(move(i,p,false))break
  }
 }
 return mesh
}
globalThis.smoothSurface=smoothSurface
if(typeof module!=='undefined')module.exports=smoothSurface
})()
