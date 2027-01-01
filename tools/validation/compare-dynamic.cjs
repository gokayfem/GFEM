// node tools/validation/compare-dynamic.cjs [path/to/ccx.exe] [output.json]
'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os')
const {join,resolve,dirname}=require('node:path')
const {execFileSync}=require('node:child_process')
const modal=require('../../src/studies/sparse-modes')
const beam=require('../../src/models/modal-example')
const {reference}=require('./compare-modes.cjs')
const exe=resolve(process.argv[2]||join(__dirname,'../../../ccx-tool/ccx_i4_static.exe'))
const output=resolve(process.argv[3]||join(__dirname,'../../docs/audit/ccx-dynamic-12.json'))
const version=require('node:child_process').spawnSync(exe,['-v'],{encoding:'utf8'})
const report={
 reference:(version.stdout+version.stderr).trim(),
 sha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(exe)).digest('hex'),
 model:'120 × 24 × 16 mm cantilever, clamped X=0 face, E=210000 MPa, nu=0.3, rho=7.85e-9 tonne/mm³',
 metrics:'Ascending frequencies by rank, absolute relative difference referred to CCX, and unweighted translational nodal MAC. Each row uses a common mesh. nx, ny, nz count cells.',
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
 // Fortran drops E for three-digit exponents in a fixed-width field.
 const dat=fs.readFileSync(join(cwd,'modes.dat'),'utf8')
 const data=reference(dat.replace(/(\d\.\d+)([+-]\d{3})(?=\s|$)/g,'$1E$2'),m.nodes.length)
 assert.equal(data.length,count)
 return data
}

function compare(nx,ny,nz){
 const model=refine(nx,ny,nz)
 model.elements.forEach(e=>e.type='Hex8I')
 const root=resolve(os.tmpdir()),cwd=fs.mkdtempSync(join(root,'gfem-dynamic-ccx-'))
 let target
 try{target=solveCCX(model,'C3D8I',cwd,nx===64?32:12)}
 finally{assert.equal(dirname(cwd),root);fs.rmSync(cwd,{recursive:true,force:true})}
 for(const hex8iMass of ['nodal','dynamic']){
  const dynamic=hex8iMass==='dynamic'
  const options={hex8iMass,count:dynamic&&nx===64?18:6,subspace:dynamic&&nx===64?48:16,tolerance:1e-7}
  const {modes,summary}=modal.run(model,options)
  assert.equal(summary['Free coordinates'],3*(nx*(ny+1)*(nz+1)+(dynamic?model.elements.length:0)))
  assert.equal(modes.length,options.count)
  const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
  const rows=modes.map(({frequency,residual,U},i)=>{
   const {hz,q}=target[i],v=U.flatMap(a=>a.slice(0,3))
   assert.equal(v.length,q.length)
   const relativeDifference=Math.abs(frequency/hz-1)
   assert.ok(Number.isFinite(relativeDifference)&&residual<=options.tolerance)
   const scores=target.map(t=>dot(v,t.q)**2/(dot(v,v)*dot(t.q,t.q)))
   assert.ok(scores.every(Number.isFinite))
   const mac=scores[i],bestMAC=Math.max(...scores),j=scores.indexOf(bestMAC)
   return {mode:i+1,gfemHz:frequency,ccxHz:hz,residual,relativeDifference,mac,
    bestMatch:{mode:j+1,ccxHz:target[j].hz,mac:bestMAC,relativeDifference:Math.abs(frequency/target[j].hz-1)}}
  })
  const maxDifference=Math.max(...rows.map(a=>a.relativeDifference)),minMAC=Math.min(...rows.map(a=>a.mac))
  const rankMatches=rows.every(r=>r.mode===r.bestMatch.mode)
  console.log(nx,ny,nz,hex8iMass,maxDifference,minMAC,rankMatches)
  report.cases.push({nx,ny,nz,type:'Hex8I',ccxType:'C3D8I',referenceCount:target.length,options,summary,maxDifference,minMAC,rankMatches,rows})
 }
}
for(const dims of [[8,2,2],[16,4,4],[24,6,6],[64,1,1]])compare(...dims)
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n')
for(const c of report.cases.filter(c=>c.options.hex8iMass==='dynamic')){
 assert.ok(c.rankMatches&&c.maxDifference<1e-6&&c.minMAC>1-1e-8,'Dynamic comparison failed for '+[c.nx,c.ny,c.nz])
}
