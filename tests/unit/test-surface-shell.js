// Integration check. Remesh the hyperbolic paraboloid, convert warped
// quads to flat facets and distribute a vertical load along the right edge.
// To regenerate the browser example run node tests/unit/test-surface-shell.js --write
'use strict'
const assert=require('node:assert/strict')
const saddle=require('../../src/mesh/surface-examples')().saddle
const result=require('../../src/mesh/surface')(saddle,{mode:'mixed',maxDeviation:.2})
const m=require('../../src/io/surface-io').asShell(result)
const edge=x=>m.nodes.map((_,i)=>i).filter(i=>m.nodes[i][0]===x).sort((i,j)=>m.nodes[i][1]-m.nodes[j][1])
m.name='Saddle · vertical edge load'
m.notes='Steel saddle clamped at X = −65 mm. A vertical 10 N downward force is distributed uniformly on the opposite straight edge. Flat facets approximate the curved sheet. Results require mesh refinement.'
m.props.thickness=2
m.supports=[{nodes:edge(-65),values:[0,0,0,0,0,0]}]
const loaded=edge(65),y=i=>m.nodes[loaded[i]][1]
assert(y(0)===-50&&y(loaded.length-1)===50)
m.loads=loaded.map((k,i)=>{
 const dy=y(Math.min(i+1,loaded.length-1))-y(Math.max(i-1,0))
 return {kind:'nodal',nodes:[k],vector:[0,0,-.05*dy]}
})
const r=require('../../src/mechanics/elements').solve(m)
const expected=[0,0,10,0,-650,0],total=expected.map(()=>0)
r.R.forEach((force,i)=>{
 const p=m.nodes[i]
 for(let j=0;j<3;j++){
  const a=(j+1)%3,b=(j+2)%3
  total[j]+=force[j]
  total[3+j]+=force[3+j]+p[a]*force[b]-p[b]*force[a]
 }
})
assert(total.every((f,i)=>Math.abs(f-expected[i])<1e-6))
const work=m.loads.reduce((s,l)=>s+l.vector[2]*r.U[l.nodes[0]][2],0)
assert(r.energy>0&&Math.abs(work/2-r.energy)<1e-7*r.energy)
if(process.argv.includes('--write'))require('node:fs').writeFileSync(require('node:path').join(__dirname,'../../examples/saddle-loaded.json'),JSON.stringify(m)+'\n')
console.log('Remeshed saddle shell passed energy and force/moment balance. Support Z = '+total[2]+' N, moment Y = '+total[4]+' N mm.')
