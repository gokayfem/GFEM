'use strict'
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const design=require('../../src/print/web-design')
const {optimize,recheck}=require('../../src/print/web-optimize')
const {reconstruct}=require('../../src/print/web-profile')
const audit=require('../../src/print/audit')
const contacts=require('../../src/print/intersections')
const stl=require('../../src/print/stl')
const mf=require('../../src/print/three-mf')
const lib=require('../../src/mechanics/elements')

function near(a,b,tol=1e-7){
 assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b)
}
// A non-preset 6 × 4 × 2 model in millimetres. Compare each weighted solve
// against an independently assembled GFEM model using the band solver.
const plate={
 size:[12,8],cell:2,layers:2,thickness:3,minimum:1,radius:.5,iterations:4,fraction:.6,E:3000,nu:.26,
 pads:{root:{rect:[0,0,2,8]},tip:{rect:[10,2,2,4]}},fixed:['root'],
 cases:[{forces:{tip:[0,-50,0]}},{weight:.3,forces:{tip:[5,0,-10]}}]
}
const solved=optimize(plate)
function reference(load){
 const nodes=[],elements=[],clamped=[],loaded=[]
 for(let z=0;z<=2;z++)for(let y=0;y<=4;y++)for(let x=0;x<=6;x++){
  if(x<=1)clamped.push(nodes.length)
  if(x>=5&&y>=1&&y<=3)loaded.push(nodes.length)
  nodes.push([2*x,2*y,1.5*z])
 }
 for(let z=0;z<2;z++)for(let y=0;y<4;y++)for(let x=0;x<6;x++){
  const n=x+7*y+35*z,rho=solved.density[x+6*y]
  elements.push({type:'Hex8',nodes:[0,1,8,7,35,36,43,42].map(i=>i+n),
   props:{E:3000*(1e-4+.9999*rho**3)}})
 }
 const m=lib.solve({nodes,elements,solver:'band',props:{E:3000,nu:.26},
  supports:[{nodes:clamped,values:[0,0,0]}],
  loads:[{kind:'nodal',nodes:loaded,vector:load.map(x=>x/loaded.length)}]})
 assert.equal(m.solver.method,'band')
 return 2*m.energy
}
const [a,b]=plate.cases.map(c=>reference(c.forces.tip))
near(solved.results[0].compliance,a)
near(solved.results[1].compliance,b)
near(solved.history.at(-1),a+.3*b)
const scaled=optimize({...plate,E:6000})
near(scaled.history.at(-1),solved.history.at(-1)/2)
const rerouted=optimize({...plate,cases:[plate.cases[1]]})
assert.ok(solved.density.some((v,i)=>Math.abs(v-rerouted.density[i])>.01))
const lost=new Uint8Array(24).fill(1)
for(let i=2;i<24;i+=6)lost[i]=0
assert.match(recheck(solved.grid,lost).warning,/connections/)

for(const bad of [{size:[1,2]},{minimum:0},{radius:-1},{cell:.1},{layers:5},{fraction:1},{E:NaN},
 {symmetry:'x'},{cases:[]},{fixed:['absent']},{cases:[{forces:{root:[1,0,0]}}]},
 {cases:[{forces:{tip:[0,0,Infinity]}}]},{cases:[{weight:0,forces:{tip:[1,2,3]}}]},
 {voids:[{rect:[4,0,2,8]}]},{domain:[{circle:[0,0,-2]}]},{unexpected:1}])
 assert.throws(()=>optimize({...plate,...bad}),/Web design/)

function valid(surface){
 const report=audit.check(surface),cross=contacts.check(surface)
 assert.equal(report.ok,true,report.errors.join(' '))
 assert.equal(report.components,1)
 assert.ok(cross.complete&&!cross.pairs)
 return report.volume
}
async function run(){
 const {default:Module}=await import('../../native/manifold/manifold.mjs')
 const kernel=await Module({wasmBinary:readFileSync(join(__dirname,'../../native/manifold/manifold.wasm'))})
 kernel.setup()
 for(const [name,spec] of Object.entries(design.examples())){
  const frames=[]
  const solved=optimize(spec,x=>frames.push(x))
  const {grid:g,history,density}=solved
  assert.ok(history.at(-1)<history[0])
  assert.equal(frames.length,spec.iterations+1)
  for(const frame of frames){
   let free=0
   for(let i=0;i<g.n;i++){
    const d=frame.density[i]
    if(g.mask[i]===1)free+=d
    else assert.equal(d,g.mask[i]/2)
    for(const flip of g.flips)near(d,frame.density[flip(i)])
   }
   near(free/g.free,spec.fraction)
  }
  const result=reconstruct(kernel,solved),{surface,check}=result
  assert.ok(result.ribs>0)
  assert.ok(check.compliance>0&&check.compliance<history[0])
  near(result.fraction,spec.fraction,.002)
  near(valid(surface),result.volume)
  near(valid(stl.read(stl.write(surface))),result.volume,1e-5)
  const files=await require('../../src/print/zip').unpack(mf.write(surface))
  assert.ok(files['3D/3dmodel.model'].length>0)
  assert.ok(surface.vertices.every(([x,y,z])=>x>=-1e-6&&x<=g.w+1e-6&&y>=-1e-6&&y<=g.h+1e-6&&(z===0||z===g.thickness)))
  if(name==='Rotor'){
   // Four mounting bores and the hub opening must survive reconstruction.
   for(const {circle:[x,y,r]} of spec.voids.slice(0,5)){
    const distances=surface.vertices.map(([a,b])=>Math.hypot(a-x,b-y))
    near(Math.min(...distances),r)
    assert.ok(distances.filter(d=>Math.abs(d-r)<1e-5).length>=120)
   }
   assert.throws(()=>reconstruct(kernel,{grid:g,density:density.map(()=>0)}),/join all pads/)
  }
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
