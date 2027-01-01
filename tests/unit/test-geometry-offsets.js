'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const {build}=require('../../src/geometry/engine')
const {apply}=require('../../src/geometry/modifiers')
const near=(x,y,tol=1e-9)=>assert(Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' vs '+y)
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const unit=a=>{const l=Math.hypot(...a);return a.map(x=>x/l)}

// The surface remesher leaves the project remesher's browser global alone.
const browser=vm.createContext({})
for(const file of ['project/project-remesh','geometry/remesh','geometry/mesh-ops'])
 vm.runInContext(fs.readFileSync(require.resolve('../../src/'+file),'utf8'),browser)
assert.equal(typeof browser.GFEMRemesh.planGeometryEdit,'function')
assert.equal(typeof browser.GFEMSurfaceRemesh.build,'function')
const ball=build({kind:'sphere',radius:2,segments:12})
assert(browser.GFEMMeshOps.apply({vertices:ball.vertices,triangles:ball.triangles},{type:'remesh',resolution:8}).triangles.length)

// Mitered sweeps keep the section width on both sides of a corner.
const square=[[-5,-5],[5,-5],[5,5],[-5,5]]
const sweep=(points,extra)=>build({kind:'sweep',points,profile:square,...extra})
const ell=sweep([[0,0,0],[100,0,0],[100,100,0]])
assert(ell.report.ok)
near(ell.report.volume,20000)
near(sweep([[0,0,0],[100,0,0],[100,100,0]],{segments:6}).report.volume,20000)
const path=[[0,0,0],[80,10,0],[120,70,30],[100,150,90]]
const bent=sweep(path)
let length=0
for(let i=1;i<path.length;i++)length+=Math.hypot(...sub(path[i],path[i-1]))
near(bent.report.volume,100*length,.01) // Non-planar wall quads add a small error.
for(let i=1;i<path.length-1;i++)for(const other of [path[i-1],path[i+1]]){
 const axis=unit(sub(other,path[i]))
 for(const p of bent.vertices.slice(4*i,4*i+4)){
  const o=sub(p,path[i]),along=dot(o,axis)
  near(Math.hypot(...o.map((x,k)=>x-along*axis[k])),Math.hypot(5,5))
 }
}
assert.deepEqual(bent.warnings,undefined)
// A hairpin is capped at four times the section offset.
const turn=170*Math.PI/180,corner=[200,0,0]
const hairpin=sweep([[0,0,0],corner,[200+200*Math.cos(turn),200*Math.sin(turn),0]])
for(const p of hairpin.vertices.slice(4,8))assert(Math.hypot(...sub(p,corner))<=Math.hypot(20,5)+1e-9)
assert(hairpin.report.warnings.some(w=>/miter limited at 1 sharp corner/.test(w)))

// Solidify holds the wall thickness at folds for any triangulation.
const fold=[[0,0,0],[10,0,0],[0,0,10],[10,0,10],[0,10,10],[10,10,10]]
for(const triangles of [[[0,1,3],[0,3,2],[2,3,5],[2,5,4]],[[0,1,2],[1,3,2],[2,3,4],[3,5,4]]])
 for(const thickness of [2,-2]){
  const {vertices}=apply({vertices:fold,triangles},[{type:'solidify',thickness}])
  for(const i of [2,3]){
   const [x,y,z]=sub(vertices[6+i],fold[i])
   near(x,0);near(Math.abs(y),2);near(Math.abs(z),2)
  }
  near(Math.hypot(...sub(vertices[6],fold[0])),2)
 }
// Three orthogonal faces meeting at one vertex.
const tray={vertices:[[0,0,0],[10,0,0],[0,10,0],[0,0,10]],triangles:[[0,2,1],[0,1,3],[0,3,2]]}
for(const x of apply(tray,[{type:'solidify',thickness:1}]).vertices[4])near(Math.abs(x),1)
const sharp={vertices:[[0,0,0],[10,0,0],[0,0,10],[10,0,10],[0,1,0],[10,1,0]],triangles:[[0,1,3],[0,3,2],[2,3,5],[2,5,4]]}
near(Math.hypot(...sub(apply(sharp,[{type:'solidify',thickness:1}]).vertices[8],sharp.vertices[2])),4)

// A clamped bevel reports the width used, also through later modifiers.
const cube={kind:'extrude',profile:[[0,0],[10,0],[10,10],[0,10]],height:10}
const run=(...modifiers)=>build({kind:'scene',objects:[{recipe:cube,modifiers}]}).report.warnings
assert(!run({type:'bevel',width:1}).some(w=>/Bevel/.test(w)))
for(const rest of [[],[{type:'decimate',ratio:1}],[{type:'array',count:2,offset:[20,0,0]}]]){
 const found=run({type:'bevel',width:50},...rest).filter(w=>/Bevel/.test(w))
 assert.equal(found.length,1)
 assert.match(found[0],/from 50 mm to 4\.75 mm/)
}
console.log('Sweep miters, solidify folds, bevel warnings and remesh globals passed')
