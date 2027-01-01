'use strict'
const assert=require('node:assert/strict')
const F=require('../../src/mesh/mesh-tools'),lib=require('../../src/mechanics/elements')
const seed=F.boreExample()
const near=(a,b)=>assert(Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),a+' vs '+b)
for(const c of [seed,{...seed,width:30,height:55,hoop:12,radial:1,axial:1},{...seed,hoop:8,radius:24.9}]){
 const {width:w,height:h,thickness:t,hoop:n,radial:r,axial:z,radius:a}=c
 const m=F.create(c),top=lib.topology(m)
 assert.deepEqual(m,F.create(c))
 assert.equal(m.nodes.length,n*(r+1)*(z+1))
 assert.equal(new Set(m.nodes.map(x=>x.join(','))).size,m.nodes.length)
 assert.equal(m.elements.length,n*r*z)
 const seen=new Set()
 for(const [name,faces] of Object.entries(m.groups)){
  assert.equal(faces.length,name==='Bore'?n*z:name.startsWith('Z')?n*r:n*z/4)
  for(const q of faces){
   const key=q.slice().sort((x,y)=>x-y).join(',')
   assert(!seen.has(key));seen.add(key)
   assert.deepEqual(top.bounds.get(key).inds,q)
   for(const i of q){
    const [x,y,v]=m.nodes[i]
    near({Bore:Math.hypot(x,y)-a,Xmin:x+w/2,Xmax:x-w/2,Ymin:y+h/2,Ymax:y-h/2,Zmin:v,Zmax:v-t}[name],0)
   }
  }
 }
 assert.equal(top.bounds.size,seen.size)
 // Check the four signed corner Jacobians of each extruded bilinear cell.
 let volume=0
 for(const e of m.elements){
  const p=e.nodes.map(i=>m.nodes[i])
  for(let j=0;j<4;j++){
   const [x,y,b]=p[j],[u,v]=p[(j+1)%4],[s,d]=p[(j+3)%4]
   const det=((u-x)*(d-y)-(v-y)*(s-x))*(p[j+4][2]-b)
   assert(det>0)
   volume+=det/4
  }
 }
 const area=m.groups.Bore.slice(0,n).reduce((sum,[i,,,j])=>{
  const [x,y]=m.nodes[i],[u,v]=m.nodes[j]
  return sum+(x*v-y*u)/2
 },0)
 assert(area>0&&area<Math.PI*a*a)
 near(volume,(w*h-area)*t)
 m.loads=[{group:'Bore',kind:'pressure',value:1}]
 const {f}=lib.preview(m)
 for(const i of m.groups.Bore.flat()){
  const [x,y]=m.nodes[i]
  assert(x*f[i][0]+y*f[i][1]>0)
 }
}
for(const patch of [{radius:0},{radius:25},{radius:24.999999999999},{width:20},{height:Infinity},
 {thickness:-1},{hoop:4},{hoop:18},{radial:1.5},{axial:0},{hoop:10000},{size:5},{name:''}])
 assert.throws(()=>F.create({...seed,...patch}),/Mesh:/)
const {model,geometry,options}=F.loadedBore()
assert.deepEqual(geometry,seed)
assert.deepEqual(options,{})
const result=lib.solve(model)
for(let i=0;i<3;i++)near(result.R.reduce((sum,x)=>sum+x[i],0),i===0?-1000:0)
console.log('Bore mesh geometry, oriented facets, volume, corner Jacobians, pressure and load balance passed')
