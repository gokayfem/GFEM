// Compare frequencies and nodal eigenvectors on the SAME discrete models.
'use strict'
const {execFileSync}=require('node:child_process')
const {writeFileSync,readFileSync,mkdtempSync,rmSync}=require('node:fs')
const {join,resolve}=require('node:path')
const beam=require('../../src/models/modal-example')
function ccx(m,exe,cwd){
 const cells=m.elements[0].type==='Hex8'?'C3D8':'C3D8I'
 const lines=['*HEADING','Cantilever modes','*NODE,NSET=ALLN',
 ...m.nodes.map((x,i)=>[i+1,...x].join(',')),
 '*ELEMENT,TYPE='+cells+',ELSET=BEAM',
 ...m.elements.map((c,i)=>[i+1,...c.nodes.map(n=>n+1)].join(',')),
 '*NSET,NSET=FIXED','1,2,3,4','*MATERIAL,NAME=STEEL',
 '*ELASTIC',m.props.E+','+m.props.nu,'*DENSITY',String(m.props.rho),
 '*SOLID SECTION,ELSET=BEAM,MATERIAL=STEEL','*BOUNDARY','FIXED,1,3',
 '*STEP','*FREQUENCY,SOLVER=SPOOLES',m.modal.count,'*NODE PRINT,NSET=ALLN','U','*END STEP']
 writeFileSync(join(cwd,'beam.inp'),lines.join('\n')+'\n')
 const log=execFileSync(exe,['-i','beam'],{cwd,encoding:'utf8',env:{...process.env,OMP_NUM_THREADS:'1'}})
 if(log.includes('*ERROR'))throw Error(log)
 return readFileSync(join(cwd,'beam.dat'),'utf8')
}
function reference(dat,n){
 dat=dat.replace(/\r/g,'')
 const result=[]
 for(const line of dat.split('P A R T I C I P A T I O N')[0].split('\n')){
  const cols=line.trim().split(/\s+/).map(Number)
  if(cols.length===5&&cols.every(Number.isFinite)&&cols[0]===result.length+1&&cols[4]===0)
   result.push({hz:cols[3],q:[]})
 }
 const fields=dat.split(/displacements \(vx,vy,vz\).*\n/i).slice(1)
 if(fields.length!==result.length)throw Error('Missing mode shape')
 fields.forEach((field,i)=>{
  const rows=field.trim().split('\n').slice(0,n)
  if(rows.length!==n)throw Error('Incomplete nodal vectors')
  rows.forEach((line,j)=>{
   const row=line.trim().split(/\s+/).map(Number)
   if(row.length!==4||row[0]!==j+1||!row.every(Number.isFinite))throw Error('Unexpected CalculiX .dat row '+line)
   result[i].q.push(...row.slice(1))
  })
 })
 return result
}
function compare(nx,type,exe,cwd){
 const m=beam(nx)
 m.elements.forEach(e=>e.type=type)
 const ref=reference(ccx(m,exe,cwd),m.nodes.length)
 const modes=require('../../src/mechanics/elements').solve(m).modal.modes
 if(ref.length!==m.modal.count||ref.length!==modes.length)throw Error('Mode count mismatch')
 const dot=(v,w)=>v.reduce((a,x,i)=>a+x*w[i],0)
 return modes.map((mode,i)=>{
  const {hz,q}=ref[i],u=mode.U.flatMap(a=>a.slice(0,3))
  const mac=dot(q,u)**2/(dot(q,q)*dot(u,u))
  const relativeDifference=Math.abs(mode.frequency/hz-1)
  const row={nx,type,mode:i+1,gfemHz:mode.frequency,ccxHz:hz,relativeDifference,mac}
  // Enhanced formulations are different. Bound the measured discrepancy
  // separately as a regression check, without asserting equivalence.
  if(type==='Hex8I'&&!(relativeDifference<(nx===4?.066:.026)&&mac>.997))throw Error(JSON.stringify(row))
  if(type==='Hex8'&&!(relativeDifference<1e-6&&mac>1-1e-9))throw Error(JSON.stringify(row))
  return row
 })
}
if(require.main===module){
 const exe=resolve(process.argv[2]),root=mkdtempSync(join(require('node:os').tmpdir(),'gfem-modes-'))
 try{
  const rows=[4,8].flatMap(n=>['Hex8','Hex8I'].flatMap(type=>compare(n,type,exe,root)))
  writeFileSync(process.argv[3]||'modal-comparison.json',JSON.stringify(rows,null,2)+'\n')
  console.log(rows.length+' CalculiX modal comparisons. Max relative frequency difference '+Math.max(...rows.map(r=>r.relativeDifference))+', min MAC '+Math.min(...rows.map(r=>r.mac)))
 }finally{rmSync(root,{recursive:true,force:true})}
}
module.exports={ccx,reference,compare}
