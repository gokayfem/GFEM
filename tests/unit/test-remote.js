'use strict'
const assert=require('node:assert/strict')
const remote=require('../../src/project/remote')
const {quadFace}=require('../../src/mechanics/elements')
function samples(nc,n){
 const t=quadFace(nc,n)
 return t.quad.map(([r,s,z,w])=>[w,t.eval(r,s,z)])
}
const side=(nc,inds)=>({nc,inds,e:{mode:0}})
const zeros=X=>X.map(()=>[0,0,0])
function near(a,b,tol=1e-10){
 a.forEach((v,j)=>assert(Math.abs(v-b[j])<tol,v+' != '+b[j]))
}
const square=quadFace(4,4).nodes
const faces=[side(4,[0,1,2,3])]
const base={kind:'remote',vector:[0,0,4]}
const out=square.map(()=>[1,0,0])
near([remote(square,faces,{...base,moment:[0,0,8/3]},out,samples)],[4])
square.forEach(([x,y],i)=>near(out[i],[1-y/3,x/3,1]))

// Constant traction integrates to negative corner weights on Quad8.
for(const [nc,n,weights] of [[4,8,[-1/12,1/3]],[4,9,[1/36,1/9,4/9]],[3,6,[0,1/3]],[3,3,[1/3]]]){
 const X=quadFace(nc,n).nodes,f=zeros(X)
 remote(X,[side(nc,X.map((_,i)=>i))],base,f,samples)
 f.forEach((v,i)=>near(v,[0,0,4*weights[Math.floor(i/nc)]]))
}

// Shared edge between a curved quadratic triangle and a warped Quad8.
const X=[[0,0,0],[2,0,1],[2,2,2],[0,2,0],[1,0,.8],[2,1,1.8],[1,2,.7],[0,1,.2],
 [4,1,1],[3,.5,1.4],[3,1.5,1.9]]
const patch=[side(4,[0,1,2,3,4,5,6,7]),side(3,[1,8,2,9,10,5])]
for(const shift of [0,1e7]){
 const shifted=X.map(p=>p.map(v=>v+shift))
 for(const vector of [[3,-7,12],[0,0,0]]){
  const f=zeros(X),point=[4+shift,-5+shift,10+shift],moment=[3,9,-11]
  remote(shifted,patch,{kind:'remote',vector,point,moment},f,samples)
  const total=[0,0,0],torque=[0,0,0]
  f.forEach(([a,b,c],i)=>{
   const [x,y,z]=shifted[i].map((v,j)=>v-point[j])
   total[0]+=a;total[1]+=b;total[2]+=c
   torque[0]+=y*c-z*b;torque[1]+=z*a-x*c;torque[2]+=x*b-y*a
  })
  near(total,vector);near(torque,moment)
 }
}
for(const invalid of [{vector:[1,2]},{moment:[0,0,Infinity]},{point:null},{linear:[1,0,0,0]}])
 assert.throws(()=>remote(square,faces,{...base,...invalid},out,samples),/Remote load/)
assert.throws(()=>remote(square,[],base,out,samples),/empty/)
assert.throws(()=>remote(square,[side(2,[0,1])],base,out,samples),/3D faces/)
assert.throws(()=>remote(square.map((_,i)=>[i,0,0]),faces,base,out,samples),/degenerate/)
assert.throws(()=>remote(square.map(([x,y])=>[x,1e-8*y,0]),faces,base,out,samples),/inertia/)
console.log('Remote loads passed: consistent weights, torsion, curved mixed patch, eccentricity, pure couple, invalid inputs.')
