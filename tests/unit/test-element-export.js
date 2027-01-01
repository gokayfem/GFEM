'use strict'
const assert=require('node:assert/strict')
const S=require('../../src/mesh/shapes')
const L=require('../../src/mechanics/elements')
const {elementMSH}=require('../../src/io/element-export')

// Disjoint prescribed cells of every type in one results file. Include
// curved midsides, rotations, nodal couples and stress-free elements.
const model={props:{E:70000},nodes:[],elements:[],supports:[],loads:[]}
const codes={
 Tri3:2,Tri6:9,Quad4:3,Quad8:16,Quad9:10,Tet4:4,Tet10:11,
 Hex8:5,Hex20:17,Hex27:12,Wedge6:6,Wedge15:18,Wedge18:13,
 Pyramid5:7,Pyramid13:19,Pyramid14:14,Hex8I:5,
 Truss2:1,Truss3:8,Beam2:1,BeamT2:1,Frame2:1,Ground1:15,Spring2:1,Bushing2:1,
 Shell3:2,Shell4:3,Mem3:2,Mem4:3,Mem6:9,Mem8:16,Mem9:10
}
assert.deepEqual(Object.keys(codes).sort(),Object.keys(L.types).sort())
for(const [type,code] of Object.entries(codes)){
 const shape=Object.values(S).find(s=>s.gmsh===code)
 const local=shape?.nodes??(code===15?[[0,0,0]]:[[0,0,0],[2,0,0]])
 if(code===8)local.push([1,0,0])
 const ids=local.map(([r,s,t])=>{
  const index=model.nodes.length
  const x=shape?.order===2?r+.11*s*s:r
  model.nodes.push([x+4*model.elements.length,s,t])
  const rot=type==='Beam2'?.03:0
  const values=[type==='Tri3'?0:.001*x,0,0,0,rot,0]
  model.supports.push({nodes:[index],values})
  if(rot)model.loads.push({nodes:[index],kind:'nodal',vector:[4,-5,6,-7,8,9]})
  return index
 })
 model.elements.push({nodes:ids,type})
}
const s=L.solve(model),file=elementMSH(model,s)
const section=name=>file.split('$'+name+'\n')[1].split('$End'+name)[0].trim().split('\n')
const nums=line=>line.split(' ').map(Number)
assert.deepEqual(section('MeshFormat'),['2.2 0 8'])
const nodeRows=section('Nodes')
assert.equal(+nodeRows[0],model.nodes.length)
nodeRows.slice(1).forEach((v,i)=>assert.deepEqual(nums(v),[i+1,...model.nodes[i]]))
const elRows=section('Elements')
assert.equal(+elRows[0],model.elements.length)
elRows.slice(1).forEach((v,i)=>{
 const {type,nodes}=model.elements[i]
 assert.deepEqual(nums(v),[i+1,codes[type],2,i+1,i+1,...nodes.map(j=>j+1)])
})
const views=new Set()
const data={
 displacement_mm:s.U.map(a=>a.slice(0,3)),rotation_rad:s.U.map(a=>a.slice(3)),
 reaction_N:s.R.map(a=>a.slice(0,3)),reaction_moment_N_mm:s.R.map(a=>a.slice(3)),
 applied_N:s.f.map(a=>a.slice(0,3)),applied_moment_N_mm:s.f.map(a=>a.slice(3)),
 energy_N_mm:s.results.map(a=>[a.energy]),
 vm_peak_sample_MPa:s.results.map(a=>a.peak===null?null:[a.peak])
}
for(const block of file.matchAll(/\$(NodeData|ElementData)\n([\s\S]*?)\$End\1/g)){
 const rows=block[2].trim().split('\n')
 const name=JSON.parse(rows[1]),expected=data[name]
 assert(!views.has(name));views.add(name)
 assert.deepEqual(rows.slice(2,6),['1','0','3','0'])
 assert.equal(+rows[6],block[1]==='NodeData'?3:1)
 assert.equal(+rows[7],rows.length-8)
 const values=expected.flatMap((v,i)=>v?[[i+1,...v]]:[])
 assert.deepEqual(rows.slice(8).map(nums),values)
}
assert.equal(views.size,8)
assert.equal(s.results[0].peak,0)
assert.throws(()=>elementMSH(model,{...s,U:[]}),/sizes/)
assert.throws(()=>elementMSH(model,{...s,f:[[Infinity,1,2],...s.f.slice(1)]}),/values/)
if(process.argv.includes('--mesh'))process.stdout.write(file)
else console.log('Mixed Gmsh results export passed for',model.elements.length,'formulations')
