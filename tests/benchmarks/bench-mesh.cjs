'use strict'
// node tests/benchmarks/bench-mesh.cjs <baseline directory> [measured pairs] [warmup pairs]
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {performance}=require('node:perf_hooks')
if(!process.argv[2])throw Error('Supply a baseline GFEM checkout to compare.')
const baseline=path.resolve(process.argv[2])
const repo=path.resolve(__dirname,'../..')
const sourcePath=require('./source-path')
const pairs=Number(process.argv[3]??9),warmups=Number(process.argv[4]??3)
assert([pairs,warmups].every(n=>Number.isSafeInteger(n)&&n>0),'Expected positive integer counts')

const config={size:1,boxes:[{id:'Block',min:[0,0,0],max:[30,20,16]}]}
const model=require('../../src/mesh/mesh-tools').create(config)
// The exporter expects binary corner indices, while elements use cyclic rings.
const H=model.elements.map(({nodes})=>[0,1,3,2,4,5,7,6].map(i=>nodes[i]))
const Q=Object.values(model.groups).flatMap((faces,side)=>faces.map(nodes=>({nodes,side})))
const gmsh=require('../../src/io/gmsh-export').toGmsh({m:{X:model.nodes,H,Q}},Object.keys(model.groups))
const vertices=[],faces=[],n=60
for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
 const k=vertices.length
 vertices.push([i,j,2*Math.sin(i/6)*Math.cos(j/6)])
 if(i&&j)faces.push([k-n-2,k-n-1,k],[k-n-2,k,k-1])
}
const sheet={vertices,faces},options={length:1.8,mode:'mixed',iterations:16}
function jobs(dir){
 const load=file=>require(sourcePath(dir,file))
 const rt=load('src/solver/bridge')(fs.readFileSync(sourcePath(dir,'native/gfem.wasm')))
 const {create}=load('src/mesh/mesh-tools'),{topology}=load('src/mechanics/elements'),{readElements}=load('src/io/msh')
 const remesh=load('src/mesh/surface')
 return {
  structured:()=>create(config),
  topology:()=>topology(model),
  readElements:()=>readElements(gmsh),
  surfaceRemesh:()=>remesh(sheet,options,rt)
 }
}
// Shape evaluators have different function identities in separate modules.
function topologyData({X,cells,bounds}){
 const {eval:evaluate,...shape}=cells[0].t
 return {X,shape,samples:shape.quad.map(q=>evaluate(...q)),
  cells:cells.map(({t,...cell})=>{
   assert.equal(t,cells[0].t)
   return cell
  }),
  bounds:Array.from(bounds,([key,{e,...face}])=>{
   assert.equal(e,cells[e.id])
   return [key,e.id,face]
  })}
}
function median(values){
 const sorted=values.slice().sort((a,b)=>a-b),i=Math.floor(sorted.length/2)
 return (sorted[i]+sorted[sorted.length-1-i])/2
}
const engines=[jobs(baseline),jobs(repo)]
function compare(name){
 const a=[],b=[],ratios=[]
 for(let i=0;i<warmups+pairs;i++){
  const results=[],ms=[]
  for(const index of [i%2,1-i%2]){
   const run=engines[index][name]
   const start=performance.now()
   results[index]=run()
   ms[index]=performance.now()-start
  }
  const data=name==='topology'?results.map(topologyData):results
  // Older readers stored an unused thickness on solid materials.
  if(name==='readElements')for(const r of data)for(const p of Object.values(r.materials))delete p.thickness
  assert.deepStrictEqual(data[1],data[0])
  if(i<warmups)continue
  a.push(ms[0])
  b.push(ms[1])
  ratios.push(ms[0]/ms[1])
 }
 return {baselineMedianMs:median(a),currentMedianMs:median(b),medianPairedSpeedup:median(ratios),
  baselineMs:a,currentMs:b}
}
console.log(JSON.stringify({
 environment:{node:process.version,v8:process.versions.v8,platform:process.platform,release:os.release(),
  arch:process.arch,cpu:os.cpus()[0]?.model},
 baseline:path.basename(baseline),current:path.basename(repo),pairs,warmups,
 inputs:{nodes:model.nodes.length,hexes:H.length,boundaryQuads:Q.length,gmshBytes:Buffer.byteLength(gmsh),
  surface:{vertices:vertices.length,triangles:faces.length,...options}},
 verification:'Deep strict equality after every pair. Topology compares shape samples and ordered boundary owners.',
 results:Object.fromEntries(Object.keys(engines[0]).map(name=>[name,compare(name)]))
},null,2))
