;(()=>{
'use strict'
const node=typeof module!=='undefined'
const builders={
 primitives:node?require('./primitives'):globalThis.GFEMGeoPrimitives,
 profiles:node?require('./profiles'):globalThis.GFEMGeoProfiles,
 curves:node?require('./curves'):globalThis.GFEMGeoCurves,
 implicit:node?require('./implicit'):globalThis.GFEMGeoImplicit
}
const audit=node?require('../print/audit'):globalThis.PrintAudit
const kinds={cylinder:'primitives',sleeve:'primitives',sphere:'primitives',ellipsoid:'primitives',
 bezier:'curves',spline:'curves',sweep:'curves',extrude:'profiles',loft:'profiles',revolve:'profiles',implicit:'implicit',mesh:'mesh'}
function build(recipe){
 if(recipe?.kind==='scene')return (node?require('./scene'):globalThis.GFEMScene).build(recipe)
 const r=recipe
 if(!r||typeof r.kind!=='string'||!Object.hasOwn(kinds,r.kind))throw Error('Choose a supported geometry type.')
 if(r.name!=null&&(typeof r.name!=='string'||r.name.length>120))throw Error('Use a name of up to 120 characters.')
 if(r.segments!=null&&(!Number.isSafeInteger(r.segments)||r.segments>2048))throw Error('Use up to 2,048 segments.')
 if(r.points?.length>256||r.profile?.length>256||r.sections?.length>128||
   (r.kind==='loft'&&r.sections?.some(s=>s?.profile?.length>256)))throw Error('Limit each profile or path to 256 points and lofts to 128 sections.')
 if(['revolve','sweep'].includes(r.kind)&&(r.segments||64)*r.profile?.length>59000)throw Error('Reduce the profile size or segment count.')
 const mesh=r.kind==='mesh'?{vertices:r.vertices,triangles:r.triangles}:builders[kinds[r.kind]].build(r)
 return measure(mesh)
}
function measure(mesh){
 const {vertices,triangles,lines}=mesh
 if(!Array.isArray(vertices)||!vertices.length||vertices.length>120000||!Array.isArray(triangles)||(!lines&&!triangles.length)||triangles.length>120000)
  throw Error('Use up to 120,000 vertices and 120,000 triangles.')
 const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
 for(const p of vertices){
  if(!Array.isArray(p)||p.length!==3||!p.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e9))throw Error('Expected finite XYZ coordinates within ±1e9 mm.')
  for(let j=0;j<3;j++){min[j]=Math.min(p[j],min[j]);max[j]=Math.max(p[j],max[j])}
 }
 for(const t of triangles)if(!Array.isArray(t)||t.length!==3||!t.every(i=>Number.isInteger(i)&&i>=0&&i<vertices.length)||new Set(t).size<3)
  throw Error('Each triangle requires three distinct zero-based vertex indices in range.')
 const dimensions=max.map((x,j)=>x-min[j])
 if(!Math.max(...dimensions))throw Error('Geometry has zero extent.')
 const report=lines?null:audit.check({vertices,faces:triangles})
 if(report&&mesh.warnings)report.warnings.push(...mesh.warnings)
 if(report?.degenerates||report?.duplicates)throw Error(report.errors.join(' '))
 return {...mesh,dimensions,report}
}
const api={build,measure,kinds:Object.keys(kinds)}
if(node)module.exports=api
else globalThis.GFEMGeometry=api
})()
