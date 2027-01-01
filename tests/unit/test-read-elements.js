'use strict'
const assert=require('node:assert/strict')
const {readElements,demoMSH}=require('../../src/io/msh')
const Shapes=require('../../src/mesh/shapes')
const ids=n=>Array.from({length:n},(_,i)=>i)

// Sparse node tags. One body material and one boundary group.
function msh(X,cells){
 const dim=Math.max(...cells.map(c=>c[0])),tag=i=>17+7*i
 const body=[dim,'1 "Part"'].join(' '),wall=[dim-1,'2 "Surface"'].join(' ')
 const bounds='-10 -10 -10 10 10 10'
 return [
  '$MeshFormat','4.1 0 8','$EndMeshFormat',
  '$PhysicalNames','2',body,wall,'$EndPhysicalNames',
  '$Entities',dim===3?'0 0 1 1':'0 1 1 0',
  '1 '+bounds+' 1 2 0','1 '+bounds+' 1 1 0','$EndEntities',
  '$Nodes',[1,X.length,tag(0),tag(X.length-1)].join(' '),
  dim+' 1 0 '+X.length,...ids(X.length).map(tag),...X.map(v=>v.join(' ')),'$EndNodes',
  '$Elements',[cells.length,cells.length,1,cells.length].join(' '),
  ...cells.flatMap(([d,type,q],i)=>[[d,1,type,1].join(' '),[i+1,...q.map(tag)].join(' ')]),
  '$EndElements',''
 ].join('\n')
}

for(const [name,S] of Object.entries(Shapes)){
 const {dim,gmsh,nodes}=S
 const boundary=dim===3?S.faceNodes:S.edges
 const cells=[[dim,gmsh,ids(nodes.length)]]
 boundary.forEach((q,i)=>{
  const n=dim===3?S.faces[i].length:2
  const type=dim===3?Shapes[(n===3?'Tri':'Quad')+q.length].gmsh:q.length===3?8:1
  // Reverse the imported trace. A face retains its first corner.
  const rev=n===2?[q[1],q[0],...q.slice(2)]:
    [q[0],...q.slice(1,n).reverse(),...q.slice(n,2*n).reverse(),...q.slice(2*n)]
  cells.push([dim-1,type,rev])
 })
 const X=nodes.map(([r,s,t])=>[r+.02*r*s,s+.03*r*r,t+.02*r*t])
 const a=readElements(msh(X,cells))
 assert.deepEqual(a.elements,[{type:name,nodes:ids(nodes.length),material:'Part'}])
 assert.deepEqual(a.materials.Part,dim===2?{E:70000,nu:.3,thickness:1}:{E:70000,nu:.3})
 assert.deepEqual(a.groups.Surface,boundary)
 assert.throws(()=>readElements(msh(X,[...cells,cells[1]])),/duplicate boundary/)
 assert.throws(()=>readElements(msh(X.map(([x,y,z])=>[-x,y,z]),cells)),/mapping/)
}

// Share nodes on genuine mixed-element interfaces, including edge
// midpoints and face centers. No independent skin or duplicate nodes.
function patch(types){
 const X=[],cells=[]
 for(const type of types){
  const S=Shapes[type]
  const conn=S.nodes.map(([x,y,z])=>{
   if(/^(Tri|Tet|Wedge)/.test(type)){x++;y=2*y-1}
   if(/^(Pyramid|Tet)/.test(type))z++
   let i=X.findIndex(q=>q[0]===x&&q[1]===y&&q[2]===z)
   if(i<0)i=X.push([x,y,z])-1
   return i
  })
  cells.push([S.dim,S.gmsh,conn])
 }
 return [X,cells]
}
for(const names of [
 ['Quad4','Tri3'],['Quad8','Tri6'],['Quad9','Tri6'],
 ['Hex8','Wedge6','Pyramid5','Tet4'],
 ['Hex20','Wedge15','Pyramid13','Tet10'],
 ['Hex27','Wedge18','Pyramid14','Tet10']
]){
 const a=readElements(msh(...patch(names)))
 assert.deepEqual(a.elements.map(e=>e.type),names)
}
assert.throws(()=>readElements(msh(...patch(['Tri3','Quad8']))),/nonconforming edge/)
assert.throws(()=>readElements(msh(...patch(['Hex20','Pyramid14']))),/incompatible trace/)
const [X,cells]=patch(['Quad9','Tri6'])
const bad=(x,c,msg)=>assert.throws(()=>readElements(msh(x,c)),msg)
bad(X,[...cells,[1,8,[1,2,5]]],/interior/)
bad(X,[...cells,[1,8,[0,1,7]]],/incompatible boundary/)
bad(X,[...cells,[1,8,[0,2,8]]],/no parent/)
bad(X,[...cells,[1,1,[0,100]]],/unknown node/)
bad([...X,[9,9,0]],cells,/outside/)
bad(X.map(([x,y])=>[x,y,x]),cells,/XY plane/)
assert.throws(()=>readElements(msh(X,cells).replace('"Part"','"constructor"')),/reserved/)
const demo=readElements(demoMSH)
assert.equal(Object.keys(demo.groups).length,6)
assert.equal(Object.keys(demo.materials).length,2)
console.log('Mixed Gmsh import, 16 cell types, oriented traces and rejection checks passed')
