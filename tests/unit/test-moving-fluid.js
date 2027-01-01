'use strict'
const assert=require('node:assert/strict')
const fluid=require('../../src/studies/moving-fluid')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const {model,options}=fluid.example()
const run=(o={},m=model)=>fluid.run(m,{...options,...o},rt)
const norm=a=>Math.hypot(...a.flat())
const diff=(a,b)=>{const y=b.flat();return norm(a.flat().map((x,i)=>x-y[i]))}
const initial=JSON.stringify({model,options})
const rest=run({pressure:0,steps:10})
assert.equal(norm(rest.U)+norm(rest.V),0)
assert.equal(rest.summary.maxEnergyError,0)

const series=[1,2,4].map(r=>run({dt:options.dt/r,steps:options.steps*r}))
const ratio=diff(series[0].U,series[1].U)/diff(series[1].U,series[2].U)
assert(ratio>3.9&&ratio<4.1)
for(const metric of ['maxEnergyError','Relative work defect']){
 const [a,b,c]=series.map(q=>q.summary[metric])
 console.log(metric,a,b,c)
 assert(a<5e-5&&a>3.9*b&&b>3.9*c)
}
const {curves,summary}=series[0]
const solid=curves['Solid energy · N·mm'],work=curves['Work on solid · N·mm']
const total=curves['Total energy · N·mm']
const z=options.pressure/options.bulk
const E0=8*8*4*options.bulk*(-z-Math.log1p(-z))
assert(Math.abs(total[0][1]-E0)<1e-12)
assert(work.some(([,v])=>v>E0*.5)&&work.some(([,v],i)=>i&&v<work[i-1][1]))
assert(work.every(([,v],i)=>Math.abs(v-solid[i][1])<5e-5*E0))
assert.equal(summary['Interface nodes'],25)
assert(summary.minJ>.98&&summary.peakPressure>options.pressure)
assert.equal(JSON.stringify({model,options}),initial)

// Freely translating chamber. Each reference brick consists of six equal tets.
const velocity=model.nodes.map(()=>[130,-90,50])
const free=run({velocity}, {...model,supports:[]})
const mass=model.nodes.map(()=>0)
for(const {nodes,material} of model.elements){
 const height=material==='Lid'?1:2
 for(const i of nodes)mass[i]+=model.materials[material].rho*4*height/24
}
const momentum=v=>[0,1,2].map(d=>v.reduce((s,p,i)=>s+p[d]*mass[i],0))
assert(diff(momentum(free.V),momentum(velocity))<1e-11*norm(momentum(velocity)))
assert(diff(free.V,velocity)>100)

// Equal longitudinal impedance in the linear limit. Mirror-free, identical
// brick splits give each interior plane node mass proportional to face area.
function wave(n){
 const nodes=[],elements=[],supports=[],velocity=[]
 const K=4,rho=1e-9,c=Math.sqrt(K/rho),L=8,A=1e-4*c
 for(let k=0;k<=n;k++){
  for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
   const end=k===0||k===n
   supports.push({nodes:[nodes.length],values:[0,0,end?0:null]})
   nodes.push([x,y,L*k/n])
   velocity.push([0,0,end?0:A*Math.sin(Math.PI*k/n)])
  }
  if(k<n)for(const [i,j] of [[1,2],[2,3],[3,7],[7,4],[4,5],[5,1]])
   elements.push({type:'Tet4',nodes:[0,i,j,6].map(a=>a+4*k),material:k<n/2?'Fluid':'Rod'})
 }
 const materials={Fluid:{rho},Rod:{rho,E:K,nu:0,hyperelastic:true}}
 const m={type:'Tet4',mode:'solid',nodes,elements,supports,loads:[],materials}
 const steps=5*n,dt=L/(2*c*steps)
 const q=run({velocity,steps,dt,bulk:K,pressure:0},m)
 const scale=A*L/(Math.PI*c)
 const uErr=Math.max(...q.U.map((v,i)=>Math.abs(v[2]/scale-Math.sin(Math.PI*nodes[i][2]/L))))
 const half=Math.PI/(2*n),sinc=Math.sin(half)/half
 const pErr=Math.max(...q.cellPressure.slice(0,n*3).map((p,i)=>
  Math.abs(p/(rho*c*A)+sinc*Math.cos(Math.PI*(Math.floor(i/6)+.5)/n))))
 assert(q.cellPressure.slice(n*3).every(p=>p===null))
 return {n,uErr,pErr}
}
const waves=[8,16,32].map(wave)
console.log('Guided standing wave',waves)

for(const key of ['uErr','pErr']){
 const [a,b,c]=waves.map(q=>q[key])
 assert(a>3*b&&b>3*c&&c<.0006)
}

for(const [o,msg] of [[{bulk:0},/bulk/],[{pressure:1.25},/bulk/],[{fluid:'Missing'},/material/],
 [{dt:.01},/acoustic/],[{steps:20001},/steps/],[{velocity},/restrained/],
 [{velocity:[[1,2,3]]},/velocities/],[{viscosity:1},/Unsupported/]])
 assert.throws(()=>run(o),msg)
for(const [patch,msg] of [[{loads:[{}]},/pressure/],
 [{supports:[{nodes:model.nodes.map((_,i)=>i),values:[0,0,0]}]},/fixed/],
 [{materials:{...model.materials,Lid:{rho:1,E:1,nu:0}}},/neo-Hookean/],
 [{elements:model.elements.map(e=>({...e,material:'Fluid'}))},/share|unused/]])
 assert.throws(()=>run({}, {...model,...patch}),msg)
const collapse=model.nodes.map(([x,y,z])=>[0,0,-z/options.dt])
assert.throws(()=>run({velocity:collapse,steps:1},{...model,supports:[]}),/gfem_coupled.*-2/)


// Independently differentiate single-cell energies on a skewed deformation.
function kernel(fluid,x){
 const ids=new Uint32Array([0,1,2,3])
 const g=new Float64Array([-1,-1,-1,1,0,0,0,1,0,0,0,1,1/6,4,fluid?.1:2,+fluid])
 const out=new Float64Array(27)
 rt.call('gfem_coupled',ids,g,new Float64Array(x),out)
 return out
}
const shear=kernel(true,[0,0,0,1,0,0,.75,1,0,0,0,1])
assert.equal(shear[24],1)
assert.equal(shear[25],.1)
assert.equal(shear[26],0)
for(const phase of [true,false]){
 const x=[.2,-.1,.1,1.1,.1,0,.45,.9,.2,.1,.2,1.3]
 const out=kernel(phase,x)
 for(let i=0;i<12;i++){
  const h=1e-5
  const W=d=>kernel(phase,x.map((v,j)=>i===j?v+d:v))[26]
  assert(Math.abs(out[(phase?0:12)+i]+(W(h)-W(-h))/(2*h))<1e-9)
  assert.equal(out[(phase?12:0)+i],0)
 }
}

// Reference slices are uploaded once, reused at every step, and released
// even if a sample throws or the second allocation fails.
{
 const short={...options,steps:4},handles=[]
 let calls=0
 const tracked={
  alloc(a){const h=rt.alloc(a);handles.push(h);return h},
  call(name,ids,g,x,out){
   assert.equal(ids,handles[0]);assert.equal(g,handles[1]);calls++
   return rt.call(name,ids,g,x,out)
  }
 }
 const released=count=>{
  assert.equal(handles.length,count)
  for(const h of handles)assert.throws(()=>h.read(),/Disposed/)
  handles.length=0
 }
 assert.deepEqual(fluid.run(model,short,tracked),fluid.run(model,short,{call:rt.call}))
 assert.equal(calls,short.steps+1)
 released(2)
 assert.throws(()=>fluid.run(model,short,tracked,()=>{throw Error('sample failed')}),/sample failed/)
 released(2)
 assert.throws(()=>fluid.run(model,short,{...tracked,alloc(a){
  if(handles.length)throw Error('allocation failed')
  return tracked.alloc(a)
 }}),/allocation failed/)
 released(1)
}
console.log('Moving fluid passed chamber refinement, work, momentum, guided wave, force and rejection checks.')
