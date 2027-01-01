// node tools/validation/compare-sparse-modes.cjs [path/to/ccx.exe] [output.json]
'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os')
const {join,resolve,dirname}=require('node:path')
const {execFileSync}=require('node:child_process')
const modal=require('../../src/studies/sparse-modes')
const beam=require('../../src/models/modal-example')
const {reference}=require('./compare-modes.cjs')
const exe=resolve(process.argv[2]||join(__dirname,'../../../ccx-tool/ccx_i4_static.exe'))
const output=resolve(process.argv[3]||join(__dirname,'../../docs/audit/ccx-sparse-11.json'))
const version=require('node:child_process').spawnSync(exe,['-v'],{encoding:'utf8'})
const report={
 reference:(version.stdout+version.stderr).trim(),
 sha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(exe)).digest('hex'),
 model:'120 × 24 × 16 mm cantilever, clamped X=0 face, E=210000 MPa, nu=0.3, rho=7.85e-9 tonne/mm³',
 metrics:'First six ascending frequencies, absolute relative difference referred to CCX, and unweighted translational nodal MAC. Each row uses a common mesh. nx, ny, nz count cells.',
 cases:[]
}
function refine(nx,ny,nz){
 const m=beam(nx)
 if(ny===1&&nz===1)return m
 const id=(i,j,k)=>j+(ny+1)*(k+(nz+1)*i)
 m.nodes=[];m.elements=[];m.groups.Root=[]
 for(let i=0;i<=nx;i++)for(let k=0;k<=nz;k++)for(let j=0;j<=ny;j++){
  m.nodes.push([120*i/nx,24*j/ny-12,16*k/nz-8])
  if(i===nx||j===ny||k===nz)continue
  const nodes=[id(i,j,k),id(i+1,j,k),id(i+1,j+1,k),id(i,j+1,k),
   id(i,j,k+1),id(i+1,j,k+1),id(i+1,j+1,k+1),id(i,j+1,k+1)]
  m.elements.push({nodes,type:'Hex8'})
  if(!i)m.groups.Root.push([0,4,7,3].map(t=>nodes[t]))
 }
 return m
}
function solveCCX(m,ccxType,cwd,count){
 const fixed=m.nodes.flatMap(([x],i)=>x===0?[i+1]:[])
 const records=['*HEADING','Clamped solid beam','*NODE,NSET=ALLN',
  ...m.nodes.map((x,i)=>[i+1,...x].join(',')),
  '*ELEMENT,TYPE='+ccxType+',ELSET=BODY',
  ...m.elements.map((e,i)=>[i+1,...e.nodes.map(j=>j+1)].join(',')),
  '*NSET,NSET=ROOT',...fixed,'*MATERIAL,NAME=STEEL','*ELASTIC',m.props.E+','+m.props.nu,
  '*DENSITY',m.props.rho,'*SOLID SECTION,ELSET=BODY,MATERIAL=STEEL','*BOUNDARY','ROOT,1,3',
  '*STEP','*FREQUENCY,SOLVER=SPOOLES',count,'*NODE PRINT,NSET=ALLN','U','*END STEP']
 fs.writeFileSync(join(cwd,'modes.inp'),records.join('\n')+'\n')
 const log=execFileSync(exe,['-i','modes'],{cwd,encoding:'utf8',env:{...process.env,OMP_NUM_THREADS:'1'}})
 if(log.includes('*ERROR')||!log.includes('Job finished'))throw Error(log)
 const data=reference(fs.readFileSync(join(cwd,'modes.dat'),'utf8'),m.nodes.length)
 assert.equal(data.length,count)
 return data
}
function compare(nx,ny,nz,type){
 const example=modal.example()
 const model=nx===32&&ny===1&&nz===1?example.model:refine(nx,ny,nz)
 model.elements.forEach(e=>e.type=type)
 const ccxType=type==='Hex8'?'C3D8':'C3D8I'
 const root=resolve(os.tmpdir()),cwd=fs.mkdtempSync(join(root,'gfem-ccx-modes-'))
 let target
 try{target=solveCCX(model,ccxType,cwd,nx===64&&type==='Hex8I'?32:6)}
 finally{assert.equal(dirname(cwd),root);fs.rmSync(cwd,{recursive:true,force:true})}
 const {modes,summary}=modal.run(model,example.options)
 assert.equal(summary['Free coordinates'],3*nx*(ny+1)*(nz+1))
 assert.equal(modes.length,6)
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
 const rows=modes.map(({frequency,residual,U},i)=>{
  const {hz,q}=target[i],v=U.flatMap(a=>a.slice(0,3))
  const mac=dot(v,q)**2/(dot(v,v)*dot(q,q))
  const relativeDifference=Math.abs(frequency/hz-1)
  assert.ok(Number.isFinite(mac)&&Number.isFinite(relativeDifference)&&residual<=example.options.tolerance)
  const scores=target.map(t=>dot(v,t.q)**2/(dot(v,v)*dot(t.q,t.q)))
  const bestMAC=Math.max(...scores),j=scores.indexOf(bestMAC)
  return {mode:i+1,gfemHz:frequency,ccxHz:hz,residual,relativeDifference,mac,
   bestMatch:{mode:j+1,ccxHz:target[j].hz,mac:bestMAC,relativeDifference:Math.abs(frequency/target[j].hz-1)}}
 })
 const maxDifference=Math.max(...rows.map(a=>a.relativeDifference)),minMAC=Math.min(...rows.map(a=>a.mac))
 console.log(nx,ny,nz,type,summary['Free coordinates'],maxDifference,minMAC)
 if(type==='Hex8')assert.ok(maxDifference<1e-6&&minMAC>1-1e-9)
 report.cases.push({nx,ny,nz,type,ccxType,referenceCount:target.length,options:example.options,summary,maxDifference,minMAC,rows})
}
for(const dims of [[4,1,1],[8,1,1],[16,1,1],[32,1,1],[64,1,1],[8,2,2],[16,4,4],[24,6,6]])
 for(const type of ['Hex8','Hex8I'])compare(...dims,type)
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n')

