'use strict'
const assert=require('node:assert/strict')
const convert=require('../../src/project/project-units'),lib=require('../../src/mechanics/elements'),P=require('../../src/project/project')
function near(x,y,tol=2e-8){
 assert(Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' vs '+y)
}
// Independent SI dimensions for one connected solid, shell, bar and two beams.
const si={
 nodes:[[0,0,0],[.04,0,0],[0,.04,0],[0,0,.06],[-.05,0,0],[.1,0,.06],[.2,0,.06]],
 props:{E:70e9,nu:.28,rho:2700},
 materials:{tube:{section:{kind:'circle',diameter:.02,inner:.01}},sheet:{thickness:.004,drill:.002}},
 elements:[
  {type:'Tet4',nodes:[0,1,2,3]},
  {type:'Shell3',nodes:[0,3,4],material:'sheet'},
  {type:'Truss2',nodes:[2,5],props:{area:45e-6}},
  {type:'BeamT2',nodes:[3,5],props:{width:.012,height:.018,ref:[0,2,1],shear:.85}},
  {type:'Beam2',nodes:[5,6],material:'tube'}
 ],
 supports:[{nodes:[0,4],values:[.00001,0,0,.0001,0,0]},{nodes:[1,2],values:[0,0,0]}],
 loads:[{kind:'nodal',nodes:[6],vector:[5,10,-25,.1,-.2,.3]}],gravity:[0,0,-9.81]
}
const copy=structuredClone(si),mm=convert(si,'fromSI')
assert.deepEqual(si,copy)
assert.deepEqual(mm.nodes[6],[200,0,60])
assert.deepEqual(mm.loads[0].vector,[5,10,-25,100,-200,300])
assert.deepEqual(mm.supports[0].values,[.01,0,0,.0001,0,0])
assert.deepEqual(mm.materials.sheet,{thickness:4,drill:.002})
assert.deepEqual(mm.elements[3].props,{width:12,height:18,ref:[0,2,1],shear:.85})
near(mm.elements[2].props.area,45)
near(mm.props.rho/2.7e-9,1)
const cells=lib.prepare(mm).cells
const rect=cells[3].local.section,tube=cells[4].local.section
near(rect.Iy,12*18**3/12)
near(rect.Iz,18*12**3/12)
near(tube.A,Math.PI*75)
near(tube.Iy,Math.PI*(10**4-5**4)/4)
near(tube.J,2*tube.Iy)
// Solve the same equations directly in m/N/kg for an independent dimensional check.
const a=lib.solve(si),b=lib.solve(mm)
const exported=convert(mm,'toSI')
const project=P.parse(JSON.stringify({format:'gfem-si',version:1,model:exported}))
const c=lib.solve(P.resolve(project,project.studies[0].id).part.model)
for(const result of [b,c]){
 near(result.energy,a.energy*1000)
 for(const key of ['U','R','f'])a[key].forEach((row,i)=>row.forEach((x,j)=>{
  const scale=(key==='U')===(j<3)?1000:1
  near(result[key][i][j],x*scale)
 }))
 a.results.forEach((e,i)=>near(result.results[i].peak,e.peak/1e6))
 assert.deepEqual(result.results[3].axes,a.results[3].axes)
}
function reject(change,reason){
 const m=structuredClone(si)
 change(m)
 assert.throws(()=>convert(m,'fromSI'),reason)
}
reject(m=>delete m.props.rho,/rho/)
reject(m=>delete m.materials.sheet.thickness,/thickness/)
reject(m=>delete m.elements[2].props.area,/area/)
reject(m=>delete m.elements[3].props.height,/height/)
reject(m=>delete m.materials.tube.section.diameter,/diameter/)
reject(m=>m.materials.tube.section.inner=.02,/inner/)
reject(m=>m.materials.tube.section.extra=5,/section/)
reject(m=>m.props.Iy=1,/unsupported/)
reject(m=>m.props.layers=[{}],/layers/)
console.log('Mixed SI dimensional, direct solve, project round trip and rejection checks passed.')
