'use strict'
// Static equilibrium and topology checks for the curved rotor fixture.
const assert=require('node:assert/strict')
const {area,topology,solve}=require('../../src/mechanics/elements')
const model=require('../../examples/rotor.gfem.json')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const top=topology(model)
const close=(a,b,tol)=>assert.ok(Math.abs(a-b)<=tol,a+' differs from '+b+' by more than '+tol)
assert(model.elements.every(e=>e.type==='Tet10'&&e.nodes.length===10))
assert.equal(new Set(model.elements.flatMap(e=>e.nodes)).size,model.nodes.length)
const key=ids=>ids.slice().sort((a,b)=>a-b).join(',')
const exterior=new Set(),corners=new Set(),edges=new Map()
const areas={}
for(const [group,faces] of Object.entries(model.groups)){
 areas[group]=0
 for(const ids of faces){
  const id=key(ids),side=top.bounds.get(id)
  assert(side&&ids.length===6&&!exterior.has(id))
  exterior.add(id)
  areas[group]+=area(top,side)
  const tri=side.inds.slice(0,3)
  for(const [i,a] of tri.entries()){
   corners.add(a)
   const e=key([a,tri[(i+1)%3]])
   edges.set(e,(edges.get(e)||0)+1)
  }
 }
}
assert.equal(exterior.size,top.bounds.size)
assert([...edges.values()].every(n=>n===2))
// Closed surface with thirteen through openings (bore, six windows, six bolts).
assert.equal(corners.size-edges.size+exterior.size,2-2*13)
for(const [name,diameter,height] of [['Hub bore',24,22],['Drive hole',10,10],
                                     ['Other bolt holes',10,50],['Rim',152,10]]){
 close(areas[name]/(Math.PI*diameter*height),1,.005)
}
const result=solve(model,rt)
const clamp=new Set(model.groups['Hub bore'].flat())
const loaded=new Set(model.groups['Drive hole'].flat())
for(const [i,[x,y,z]] of model.nodes.entries()){
 if(clamp.has(i)){
  close(Math.hypot(x,z),12,1e-6)
  assert(result.fixed[i].slice(0,3).every(Boolean))
  close(Math.hypot(...result.U[i]),0,1e-12)
 }else assert(!result.fixed[i].some(Boolean))
 if(loaded.has(i))close(Math.hypot(x-66,z),5,1e-6)
 else close(Math.hypot(...result.f[i]),0,1e-12)
}
function wrench(forces){
 const sum=[0,0,0,0,0,0]
 for(const [i,[a,b,c]] of forces.entries()){
  const [x,y,z]=model.nodes[i]
  const terms=[a,b,c,y*c-z*b,z*a-x*c,x*b-y*a]
  terms.forEach((v,j)=>sum[j]+=v)
 }
 return sum
}
const force=wrench(result.f),reaction=wrench(result.R)
// Nominal force centroid [66,-5,0] mm. Curved facets approximate the circle.
const expected=[0,-600,800,-4000,-52800,-39600]
for(let i=0;i<6;i++){
 close(force[i],expected[i],i<3?1e-7:15)
 close(force[i]+reaction[i],0,i<3?1e-5:1e-3)
}
const work=result.U.reduce((sum,u,i)=>sum+u.reduce((v,d,j)=>v+d*result.f[i][j],0),0)
assert(result.energy>0)
close(work,2*result.energy,1e-7*result.energy)
const peak=Math.max(...result.U.map(u=>Math.hypot(...u)))
assert(peak>.04&&peak<.065)
console.log('Rotor',model.elements.length,'Tet10, max |u|',peak.toPrecision(6),'mm, reaction N',reaction.slice(0,3).map(Math.round))


// Reproduce the scaled OMP study from the README with the packaged inputs.
const project=require('../../examples/omp-rotor.gfem.json')
const recorded=require('../../src/project/project').resolve(project,project.studies[0].id)
const rerun=solve(recorded.model,rt)
close(Math.max(...rerun.U.map(u=>Math.hypot(...u))),.05986,.000005)
close(Math.max(...rerun.results.map(e=>e.peak)),59.33,.005)
for(const [i,load] of [0,-600,800].entries()){
 close(rerun.f.reduce((sum,f)=>sum+f[i],0),load,1e-6)
 close(rerun.R.reduce((sum,r)=>sum+r[i],0),-load,1e-6)
}
