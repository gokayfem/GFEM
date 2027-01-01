'use strict'
const assert=require('node:assert/strict')
const engine=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const {analyze}=require('../../src/mesh/surface-topology')
const remesh=require('../../src/mesh/surface')
const examples=require('../../src/mesh/surface-examples')()
const F=Float64Array

// A square or rhombic lattice has a known common phase. Rotate each pinned
// frame by a different symmetry and perturb the only free frame and origin.
for(const sym of [4,6]){
 const angle=2*Math.PI/sym,h=2.5,vertices=[],faces=[]
 for(let j=0;j<3;j++)for(let i=0;i<3;i++){
  const k=vertices.length
  vertices.push([7+h*(i+j*Math.cos(angle)),4+h*j*Math.sin(angle),-3])
  if(i&&j)faces.push([k-4,k-3,k,k-1])
 }
 const {normals,csr,ids,field,flags}=analyze({vertices,faces})
 flags.fill(2);flags[4]=0
 for(let i=0;i<9;i++){
  const t=i===4 ? .21 : i*angle
  field.set([Math.cos(t),Math.sin(t),0],3*i)
 }
 const before=field.slice()
 engine.call('gfem_orient',normals,csr,ids,flags,F.of(sym,4),field)
 for(let i=0;i<9;i++){
  const k=3*i
  if(i!==4)assert.deepEqual(field.slice(k,k+3),before.slice(k,k+3))
  assert(Math.abs(Math.cos(sym*Math.atan2(field[k+1],field[k]))-1)<1e-12)
 }
 const ideal=F.from(vertices.flat()),x=ideal.slice()
 x[12]+=.23;x[13]-=.14
 const p=x.slice()
 p[0]-=.1
 const solve=spacing=>engine.call('gfem_position',x,normals,field,csr,ids,flags,F.of(sym,4,spacing),p)
 solve(h)
 assert(p.every((v,k)=>Math.abs(v-ideal[k])<1e-10),'phase for '+sym+'-fold symmetry')
 // A sliding lock permits correction along x only.
 flags[4]=1
 field.set([1,0,0],12)
 p.set(x)
 solve(h)
 assert(Math.abs(p[12]-ideal[12])<1e-10)
 assert.equal(p[13],x[13])
 assert.throws(()=>solve(0),/failed/)
}

const rect={vertices:[[0,0,0],[12,0,0],[12,8,0],[0,8,0]],faces:[[0,1,2,3]],length:1}
function check(mesh,mode,length=mesh.length){
 const label=(mesh.name||'rectangle')+' '+mode+' '+length
 const source=analyze(mesh)
 const out=remesh(mesh,{mode,length},engine)
 const {vertices,faces,quality,field,stats:s}=out,T=analyze(out)
 const open=mesh===rect||mesh===examples.saddle
 assert.equal(T.euler,open?1:0,label)
 assert.equal(T.components,1,label)
 assert.equal(T.edges.some(e=>e.faces.length===1),open,label)
 assert.equal(s.euler,T.euler);assert.equal(s.components,T.components)
 assert.equal(s.inputArea,source.area);assert.equal(s.area,T.area)
 assert(Math.abs(s.area/s.inputArea-1)<.05,label)
 assert.equal(quality.length,faces.length)
 assert(quality.every(q=>q>0&&q<=1),label)
 const quads=faces.filter(f=>f.length===4).length
 if(mode==='mixed')assert(quads>faces.length/2,label)
 else assert.equal(quads,mode==='quad'?faces.length:0,label)
 assert(Math.abs(s.meanLength/length-1)<.25,label)
 assert(s.sampleCount>vertices.length+mesh.vertices.length,label)
 assert(s.sampleMax>=s.sampleRms&&s.sampleRms>=0,label)
 assert(s.sampleMax<length&&s.sampleRms<.15*length,label)
 if(mesh!==rect)assert(s.sampleRms>0,label)
 const corners=(m,t)=>m.vertices.filter((_,i)=>t.flags[i]===2)
 for(const p of corners(mesh,source))assert(corners(out,T).some(q=>q.every((v,k)=>v===p[k])),label)
 assert.equal(field.length,3*vertices.length)
 for(let k=0;k<field.length;k+=3){
  const v=field.subarray(k,k+3)
  assert(Math.abs(Math.hypot(...v)-1)<1e-10,label)
  assert(Math.abs(v.reduce((s,x,i)=>s+x*T.normals[k+i],0))<1e-10,label)
  if(T.flags[k/3])assert.deepEqual(v,T.field.subarray(k,k+3),label)
 }
 if(mesh===rect){
  assert(s.sampleMax<1e-10,label)
  assert.equal(corners(out,T).length,4,label)
  if(mode!=='tri'){
   const aligned=T.edges.filter(({a,b})=>{
    const [x,y]=vertices[a],[u,v]=vertices[b]
    return Math.min(Math.abs(x-u),Math.abs(y-v))<Math.sin(Math.PI/18)*Math.hypot(x-u,y-v)
   })
   assert(aligned.length>.8*T.edges.length,label+' edges within ten degrees of axes')
  }
 }
 return faces.length
}
for(const mode of ['tri','mixed','quad']){
 for(const mesh of Object.values(examples))check(mesh,mode)
 assert(check(rect,mode,1)>2*check(rect,mode,2))
}
for(const [patch,error] of [
 [{faces:[]},/nonempty/],
 [{vertices:[[NaN,0,0],...rect.vertices.slice(1)]},/finite/],
 [{faces:[[0,1,4]]},/index/],
 [{faces:[[0,1,1]]},/Repeated/],
 [{faces:[[0,1,2],[2,1,0]]},/Duplicate/],
 [{faces:[[0,1,2],[2,0,3]]},/winding/],
 [{faces:[[0,1,3,2]]},/Degenerate/],
 [{vertices:[...rect.vertices,[2,2,1]],faces:[[0,1,2],[1,0,3],[0,1,4]]},/Non-manifold edge/]
])assert.throws(()=>remesh({...rect,...patch},{},engine),error)
for(const opts of [{length:0},{crease:181},{iterations:.5},{mode:'other'}])
 assert.throws(()=>remesh(rect,opts,engine),/Check/)
console.log('Surface field kernels, presets, topology, locks, sizing, distance and rejection checks passed')

const baseline=JSON.stringify(examples)
for(const mode of ['tri','mixed','quad']){
 for(const mesh of [examples.torus,examples.flange]){
  const result=remesh(mesh,{mode,preserveShape:true},engine)
  const {stats,faces,quality}=result
  assert(stats.conforming)
  assert(stats.sampleMax<1e-8)
  assert(Math.abs(stats.area/stats.inputArea-1)<1e-10)
  assert.equal(stats.euler,0)
  assert.equal(stats.components,1)
  if(mode!=='mixed')assert(faces.every(f=>f.length===(mode==='quad'?4:3)))
  if(mesh===examples.torus){
   assert(Math.min(...quality)>.7)
   if(mode!=='tri')assert.equal(faces.length,mesh.faces.length/2)
  }
 }
 const {stats}=remesh(examples.saddle,{mode,preserveShape:true},engine)
 assert.equal(stats.conforming,false)
 assert(stats.sampleMax<=stats.deviationLimit)
}
assert(remesh(examples.saddle,{preserveShape:true,maxDeviation:.01},engine).stats.sampleMax<=.01)
assert.throws(()=>remesh(examples.torus,{preserveShape:true,maxDeviation:0},engine),/positive/)
assert.throws(()=>remesh(examples.torus,{preserveShape:'false'},engine),/boolean/)
assert.equal(JSON.stringify(examples),baseline)
