'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const {readElements,readMSH}=require('../../src/io/msh')
const {readOBJ,asShell}=require('../../src/io/surface-io')
const lib=require('../../src/mechanics/elements')
const {example,refine}=require('../../src/mesh/stress-refine')
const tools=require('../../src/mesh/mesh-tools')

const section=(name,lines)=>['$'+name,...lines,'$End'+name].join('\n')+'\n'
// blocks: [dim,entity,type,cells]
function msh(X,blocks,head=''){
 let id=0
 const body=blocks.flatMap(([d,e,type,cells])=>[[d,e,type,cells.length].join(' '),...cells.map(q=>[++id,...q.map(i=>i+1)].join(' '))])
 const [d,e]=blocks.at(-1)
 return section('MeshFormat',['4.1 0 8'])+head+
  section('Nodes',[[1,X.length,1,X.length].join(' '),[d,e,0,X.length].join(' '),...X.map((_,i)=>i+1),...X.map(p=>p.join(' '))])+
  section('Elements',[[blocks.length,id,1,id].join(' '),...body])
}
const box='0 0 0 1 1 1'

// Imported solids carry no thickness and can be refined.
const ex=example()
const solid=readElements(msh(ex.nodes,[[2,1,2,ex.groups.Root],[2,2,2,ex.groups.Tip],[3,1,4,ex.elements.map(e=>e.nodes)]]))
assert.deepEqual(solid.materials.Solid,{E:70000,nu:.3})
assert(!('notes' in solid))
solid.supports=[{group:'Entity 1',values:[0,0,0]}]
solid.loads=[{kind:'force',group:'Entity 2',vector:[0,0,-400]}]
const solved=lib.solve(solid),fresh=refine(solid,solved)
assert(fresh.marked>0)
const legacy=structuredClone(solid)
legacy.materials.Solid.thickness=1
assert.equal(refine(legacy,solved).marked,fresh.marked)
legacy.materials.Solid.eigen=.001
assert.throws(()=>refine(legacy,solved),/isotropic/)

// Lower-dimensional physical groups are reported. Untagged ones stay silent.
const tet=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]]
const tetBlocks=[[0,1,15,[[0]]],[1,1,1,[[0,1]]],[3,1,4,[[0,1,2,3]]]]
const named=section('PhysicalNames',['2','1 1 "ClampEdge"','0 2 "LoadPoint"'])+
 section('Entities',['1 1 0 1','1 0 0 0 2 2 3','1 '+box+' 1 1 0','1 '+box+' 0 0'])
const dropped=readElements(msh(tet,tetBlocks,named))
assert.deepEqual(Object.keys(dropped.groups),[])
assert.match(dropped.notes,/Skipped point and edge groups \(3\): LoadPoint, Point 3, ClampEdge\./)
require('../../src/project/contract')(dropped,lib.types)
assert(!('notes' in readElements(msh(tet,tetBlocks))))
const many=section('Entities',['1 0 0 1','1 0 0 0 10 1 2 3 4 5 6 7 8 9 10','1 '+box+' 0 0'])
assert.match(readElements(msh(tet,[tetBlocks[0],tetBlocks[2]],many)).notes,/\(10\).* and 2 more\./)
const plane=readElements(msh(tet.slice(0,3),[[0,1,15,[[0]]],[1,1,1,[[0,1]]],[2,1,2,[[0,1,2]]]],
 section('PhysicalNames',['2','1 1 "ClampEdge"','0 2 "LoadPoint"'])+
 section('Entities',['1 1 1 0','1 0 0 0 1 2','1 '+box+' 1 1 0','1 '+box+' 0 0'])))
assert.equal(plane.materials.Solid.thickness,1)
assert.deepEqual(Object.keys(plane.groups),['ClampEdge'])
assert.match(plane.notes,/Skipped point groups \(1\): LoadPoint\./)

// The Elements reader enforces solver limits. The Hex8 reader keeps its own.
function strip(nx,ny){
 const X=[],cells=[],at=(i,j)=>j*(nx+1)+i
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)X.push([i,j,0])
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)cells.push([at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)])
 return {X,cells}
}
const wide=strip(120,99) // 12,100 nodes, 11,880 cells
assert.throws(()=>readElements(msh(wide.X,[[2,1,3,wide.cells]])),/12100 nodes, limit is 12000/)
const dense=strip(101,100) // 10,302 nodes, 10,100 cells
assert.throws(()=>readElements(msh(dense.X,[[2,1,3,dense.cells]])),/1 to 10000/)
const fits=strip(100,100)
assert.equal(readElements(msh(fits.X,[[2,1,3,fits.cells]])).elements.length,10000)
{
 const n=11000,X=[],cells=[]
 for(let i=0;i<=n;i++)X.push([i,0,0],[i,1,0],[i,1,1],[i,0,1])
 for(let i=0;i<n;i++)cells.push([0,1,2,3,4,5,6,7].map(k=>4*i+k))
 const text=msh(X,[[3,1,5,cells]])
 assert.equal(readMSH(text).H.length,n)
 assert.throws(()=>readElements(text),/limit is 12000/)
}

// Roundoff in a span does not add a cell.
const bar=(a,b,size=.1)=>({size,boxes:[{id:'A',min:[a,0,0],max:[b,size,size]}]})
assert.equal(tools.create(bar(.1,.4)).elements.length,3)
assert.equal(tools.create(bar(0,.7)).elements.length,7)
assert.equal(tools.create(bar(0,.71)).elements.length,8)
assert.equal(tools.create(bar(0,.5,1)).elements.length,1)
for(let i=0;i<20;i++)for(let k=1;k<12;k++)
 assert.equal(tools.create(bar(+(i*.1).toFixed(1),+((i+k)*.1).toFixed(1))).elements.length,k)
// Meshes saved with the old rounding can still be remeshed.
const P=require('../../src/project/project'),R=require('../../src/project/project-remesh')
const old=tools.create(bar(.1,.4),true),doc=P.empty()
assert.equal(old.elements.length,4)
const sid=P.addModel(doc,old,'structural',{},bar(.1,.4))
const finer={...bar(.1,.4),size:.05}
assert.equal(R.plan(doc,sid,tools.create(finer),finer).project.parts[0].model.elements.length,24)

// OBJ records without geometry stay quiet. Skipped geometry is reported.
const v='v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3\n'
assert.deepEqual(Object.keys(readOBJ('# c\nmtllib a.mtl\no part\ng side\nusemtl red\ns off\n\n'+v)),['vertices','faces'])
const obj=readOBJ(v+'fo 1 3 4\nl 1 2\nl 2 3\n')
assert.equal(obj.warnings.length,1)
assert.match(obj.warnings[0],/fo ×1, l ×2/)
assert(asShell(obj).notes.endsWith(obj.warnings[0]))
const sheet={vertices:dense.X,faces:dense.cells}
assert.throws(()=>asShell(sheet),/10,000 elements/)
assert.equal(asShell(sheet,{geometry:true}).elements.length,10100)

// The native case writer rejects unknown arguments.
const cli=(...args)=>spawnSync(process.execPath,[path.join(__dirname,'../../src/io/case.js'),...args],{encoding:'utf8',timeout:30000})
for(const args of [['typo'],[''],['12'],['-1'],['1.5'],['1','abc'],['1','5'],['1','4','extra']]){
 const r=cli(...args)
 assert.equal(r.status,1,args.join(' '))
 assert.equal(r.stdout,'')
 assert.match(r.stderr,/Usage: node src\/io\/case\.js/)
}
assert.match(cli('--help').stdout,/Usage:/)
assert.match(cli().stdout,/^GFEM1 /)
const pull=cli('1','4')
assert.equal(pull.status,0,pull.stderr)
assert.match(pull.stdout,/^GFEM1 45 16\n/)
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gfem-case-'))
try{
 const file=path.join(dir,'pull.json')
 fs.writeFileSync(file,JSON.stringify({...require('../../src/models/model').preset(1),n:4}))
 assert.equal(cli(file).stdout,pull.stdout)
}finally{fs.rmSync(dir,{recursive:true,force:true})}
console.log('Mesh import, grid rounding, OBJ warnings and case CLI checks passed')
