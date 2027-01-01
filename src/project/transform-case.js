// Active rigid change of placement for a detached structural model.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
const identity=[[1,0,0],[0,1,0],[0,0,1]]
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0)
const full=s=>!s.basis&&s.values.length===3&&s.values.every(Number.isFinite)
function check(ok,msg){if(!ok)throw Error('Transform: '+msg)}
function reason(m){
 if(!m.elements?.length||m.elements.some(e=>!['Tet4','Hex8','Pyramid5','Wedge6'].includes(e.type)))
  return 'Use Tet4, Hex8, Wedge6 or Pyramid5 solid elements.'
 for(const k of ['steps','transient','modal','obstacles','contact','inertia','equations'])
  if(k in m)return 'Use linear static solids without '+k+'.'
 // Older Gmsh imports stored an unused thickness on solids.
 const allowed=['E','nu','rho','eigen','bbar','catalog','thickness']
 for(const p of [m.props,...Object.values(m.materials||{}),...m.elements.map(e=>e.props)])
  for(const k of Object.keys(p||{}))if(!allowed.includes(k))return 'Use isotropic elastic properties without '+k+'.'
 if(['pcg','pcg-mg','pcg-schwarz','band'].includes(m.solver)&&m.supports?.some(s=>!full(s)))
  return 'Select Auto for a rotated partial or local support.'
 return ''
}
function triple(a){return Array.isArray(a)&&a.length===3&&[...a].every(Number.isFinite)}
function placement({axis,angle,offset=[0,0,0]}){
 check(triple(axis)&&axis.some(x=>x!==0),'Enter a finite nonzero XYZ axis.')
 check(triple(offset)&&Number.isFinite(angle),'Enter a finite angle and XYZ offset.')
 const scaled=axis.map(v=>v/Math.max(...axis.map(Math.abs)))
 const u=scaled.map(x=>x/Math.hypot(...scaled))
 const t=(angle%360)*Math.PI/180,c=Math.cos(t),s=Math.sin(t)
 function rotate([x,y=0,z=0]){
  const [a,b,d]=u,h=dot(u,[x,y,z])*(1-c)
  return [c*x+s*(b*z-d*y)+h*a,c*y+s*(d*x-a*z)+h*b,c*z+s*(a*y-b*x)+h*d]
 }
 function move(p){
  check(triple(p),'Expected a finite XYZ point.')
  const result=rotate(p).map((v,i)=>v+offset[i])
  check(triple(result),'Coordinate overflow.')
  return result
 }
 return {move,rotate,offset}
}
function point(p,options){return placement(options).move(p)}
function transform(model,options){
 const {move,rotate,offset}=placement(options)
 const issue=reason(model)
 check(!issue,issue)
 lib.preview(model)
 const m=structuredClone(model)
 m.nodes=m.nodes.map(move)
 if(m.gravity)m.gravity=rotate(m.gravity)
 for(const q of m.loads||[]){
  if(q.vector){
   check(q.vector.length<=3,'Nodal rotations are inactive on solids.')
   q.vector=rotate(q.vector)
  }
  if(q.point)q.point=move(q.point)
  if(q.moment)q.moment=rotate(q.moment)
  if(q.linear){
   // a + g·x = (a - Rg·offset) + Rg·x'
   const g=rotate(q.linear.slice(1))
   q.linear=[q.linear[0]-dot(g,offset),...g]
  }
 }
 for(const q of m.supports||[]){
  check(q.values.length<=3,'Use translational support components only.')
  if(full(q))q.values=rotate(q.values)
  else{
   q.basis=(q.basis||identity).map(rotate)
   q.basis.forEach((row,i)=>q.basis.forEach((r,j)=>
    check(Math.abs(dot(row,r)-Number(i===j))<1e-9,'Support basis must be orthonormal.')))
  }
 }
 check(lib.preview(m).f.every(row=>row.every(Number.isFinite)),'Nonfinite transformed loads.')
 return m
}
const api={point,reason,transform}
if(node)module.exports=api
else globalThis.GFEMTransform=api
})()
