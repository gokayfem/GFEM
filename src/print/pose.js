// Right-handed build orientations. Dimensions and layer thickness are in mm.
;(()=>{
'use strict'
const rotations={
 '+Z':([x,y,z])=>[x,y,z],
 '-Z':([x,y,z])=>[x,-y,-z],
 '+X':([x,y,z])=>[-z,y,x],
 '-X':([x,y,z])=>[z,y,-x],
 '+Y':([x,y,z])=>[x,-z,y],
 '-Y':([x,y,z])=>[x,z,-y]
}
const epsilon=1e-8
function check(ok,message){if(!ok)throw Error('Print pose: '+message)}
function triple(v){return Array.isArray(v)&&v.length===3}
function positive(x){return Number.isFinite(x)&&x>0}
function validate(mesh,bed){
 const {vertices,faces}=mesh||{}
 check(triple(bed)&&positive(bed[0])&&positive(bed[1])&&positive(bed[2]),'invalid build volume')
 check(Array.isArray(vertices)&&vertices.length&&vertices.length<=100000,'invalid vertex count')
 check(Array.isArray(faces)&&faces.length&&faces.length<=200000,'invalid triangle count')
 for(const v of vertices){
  check(triple(v),'expected XYZ coordinates')
  for(const x of v)check(Number.isFinite(x)&&Number.isFinite(Math.fround(x)),'invalid coordinate')
 }
 for(const f of faces){
  check(triple(f),'expected triangles')
  for(const i of f)check(Number.isInteger(i)&&i>=0&&i<vertices.length,'invalid vertex index')
 }
}
function bounds(vertices){
 const min=vertices[0].slice(),max=min.slice()
 for(const v of vertices)for(let i=0;i<3;i++){
  min[i]=Math.min(min[i],v[i])
  max[i]=Math.max(max[i],v[i])
 }
 return {min,max,size:max.map((n,i)=>n-min[i])}
}
function orient(mesh,up,bed){
 const vertices=mesh.vertices.map(rotations[up])
 const {min,size}=bounds(vertices)
 const left=(bed[0]-size[0])/2,front=(bed[1]-size[1])/2
 for(const v of vertices){
  v[0]=v[0]-min[0]+left
  v[1]=v[1]-min[1]+front
  v[2]-=min[2]
 }
 return {name:mesh.name,vertices,faces:mesh.faces}
}
function place(mesh,up,bed){
 check(typeof up==='string'&&Object.hasOwn(rotations,up),'unknown up axis')
 validate(mesh,bed)
 return orient(mesh,up,bed)
}
function settings(mesh,{bed,angle=45,layer=0.2}={}){
 validate(mesh,bed)
 check(positive(layer),'invalid layer thickness')
 check(Number.isFinite(angle)&&angle>=0&&angle<=90,'invalid overhang angle')
 return {bed,layer,threshold:Math.cos(angle*Math.PI/180)}
}
function measure({vertices,faces},{bed,layer,threshold},collect){
 const {min,max,size}=bounds(vertices)
 const fits=min.every((n,i)=>n>=-epsilon&&max[i]<=bed[i]+epsilon)
 const height=size[2],count=height/layer
 const layers=Math.ceil(count-Number.EPSILON*count)
 check(Number.isSafeInteger(layers),'layer count exceeds safe range')
 const overhangs=[]
 let overhangArea=0,contactArea=0,supportVolume=0
 for(let i=0;i<faces.length;i++){
  const f=faces[i],a=vertices[f[0]],b=vertices[f[1]],c=vertices[f[2]]
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2]
  const u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2]
  const nz=x*v-y*u
  if(Math.max(Math.abs(a[2]),Math.abs(b[2]),Math.abs(c[2]))<=epsilon){
   contactArea+=Math.abs(nz)/2
   continue
  }
  if(nz>=0)continue
  const length=Math.hypot(y*w-z*v,z*u-x*w,nz)
  // Outward normals. Flag slopes strictly below the threshold from horizontal.
  if(-nz/length<=threshold+1e-12)continue
  if(collect)overhangs.push(i)
  overhangArea+=length/2
  // Project to the bed at mean height. Overlap and intervening solids are ignored.
  supportVolume+=(-nz/2)*Math.max(0,(a[2]+b[2]+c[2])/3)
 }
 const result={size,fits,overhangArea,contactArea,supportVolume,height,layers}
 if(collect)result.overhangs=overhangs
 return result
}
function analyze(mesh,options){
 return measure(mesh,settings(mesh,options),true)
}
function rank(mesh,options){
 const config=settings(mesh,options)
 const poses=Object.keys(rotations).map(up=>({
  up,...measure(orient(mesh,up,config.bed),config,false)
 }))
 return poses.sort((a,b)=>b.fits-a.fits||a.supportVolume-b.supportVolume||
  a.height-b.height||b.contactArea-a.contactArea)
}
globalThis.PrintPose={place,analyze,rank}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintPose
})()
