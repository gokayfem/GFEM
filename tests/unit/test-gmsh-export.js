'use strict'
const assert=require('node:assert/strict')
const {solve,preset,entry}=require('../../src/models/model')
const {toGmsh}=require('../../src/io/gmsh-export')
const {readMSH}=require('../../src/io/msh')
const {runImported}=require('../../src/mesh/imported')
const gfem=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const names=['Root wall','Tip face','Inner','Rear','Front','Other']
function check(id,n){
 const p={...preset(id),n,bc:'clamp',base:0,tip:{E:110,nu:.29,alpha:12,rho:4800},
  temp:0,weight:false,loads:[entry('total',1,1500)]}
 const s=solve(p),m=s.m
 const mesh=readMSH(toGmsh(s,names))
 assert.equal(mesh.X.length,m.X.length)
 mesh.X.forEach((x,j)=>x.forEach((v,k)=>assert(v===m.X[j][k])))
 assert.deepEqual(mesh.H,m.H)
 assert.equal(Object.keys(mesh.surfaces).length,6)
 for(const [j,name] of names.entries()){
  assert.deepEqual(mesh.surfaces[name],m.Q.filter(q=>q.side===j).map(q=>q.nodes))
 }
 const materials={'Region 1':m.material[0],'Region 2':m.material.at(-1)}
 mesh.regions.forEach((name,i)=>assert.deepEqual(materials[name],m.material[i]))
 const restored=runImported(gfem,mesh,{materials,
  supports:[{side:names[0],motion:[0,0,0]}],
  loads:[{side:names[1],params:[2,1500,0,0,0,0,0]}]})
 assert(Math.abs(s.energy-restored.energy)<1e-7*s.energy)
 s.U.forEach((v,i)=>v.forEach((x,k)=>assert(Math.abs(restored.U[i][k]-x)<1e-8)))
 console.log('Preset',id,'mesh',n,'· Gmsh round trip · DOFs',s.U.length*3,'· width',restored.bandwidth)
}
check(1,4)
for(const id of [6,9,10])for(const n of [4,8,12])check(id,n)
for(const bad of ['Inner','__proto__','new\nline','"'])assert.throws(
 ()=>toGmsh({m:{H:[]}},[bad,...names.slice(1)]),/Gmsh group names/)
console.log('Gmsh export checks passed')
