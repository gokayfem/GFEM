'use strict'
const fs=require('node:fs')
const path=require('node:path')
const P=require('../../src/project/project')
const maxBytes=512*1024*1024

function array(name,values,components=1,type='Float64'){
 for(const x of values)if(!Number.isFinite(x))throw Error('Invalid value in '+name)
 return `<DataArray Name="${name}" type="${type}" NumberOfComponents="${components}" format="ascii">${values.join(' ')}</DataArray>\n`
}

function renderer({nodes,elements},study){
 const offsets=[],types=[],ids=[]
 for(const e of elements){
  const size=e.type==='Tet4'?4:['Hex8','Hex8I'].includes(e.type)?8:0
  if(!size||e.nodes.length!==size)throw Error('Series export requires Tet4, Hex8 or Hex8I cells.')
  ids.push(...e.nodes)
  offsets.push(ids.length)
  types.push(size===4?10:12)
 }
 // Project solids already use cyclic face ordering, unlike structured vtu.js input.
 const mesh=`<Points>${array('positions_mm',nodes.flat(),3)}</Points>
<Cells>${array('connectivity',ids,1,'Int32')}${array('offsets',offsets,1,'Int32')}${array('types',types,1,'UInt8')}</Cells>`
 const fluid=study.kind==='moving'?elements.map(e=>Number(e.material===study.options.fluid)):null
 return ({at,U,temperature,cellPressure})=>{
  let pointData,cellData=''
  if(study.kind==='thermal'){
   if(temperature?.length!==nodes.length)throw Error('Missing nodal temperatures.')
   pointData='<PointData Scalars="temperature_C">'+array('temperature_C',temperature)+'</PointData>'
  }else{
   if(U?.length!==nodes.length||U.some(u=>u.length<3))throw Error('Missing nodal translations.')
   pointData='<PointData Vectors="displacement_mm">'+array('displacement_mm',U.flatMap(u=>[u[0],u[1],u[2]]),3)+'</PointData>'
  }
  if(fluid){
   if(cellPressure?.length!==fluid.length||fluid.some((v,i)=>v?cellPressure[i]===null:cellPressure[i]!==null))throw Error('Invalid phase data.')
   cellData='<CellData Scalars="pressure_MPa">'+array('pressure_MPa',cellPressure.map(v=>v===null?0:v))+array('is_fluid',fluid,1,'UInt8')+'</CellData>'
  }
  return `<?xml version="1.0"?>
<VTKFile type="UnstructuredGrid" version="0.1" byte_order="LittleEndian">
<UnstructuredGrid>
<FieldData><DataArray type="Float64" Name="TimeValue" NumberOfTuples="1" format="ascii">${at}</DataArray></FieldData>
<Piece NumberOfPoints="${nodes.length}" NumberOfCells="${elements.length}">
${pointData}${cellData}
${mesh}
</Piece></UnstructuredGrid></VTKFile>
`
 }
}

function main(args){
 const [input,id,output]=args
 if(args.length!==3||!Number.isSafeInteger(+id)||+id<1||!output)
  throw Error('Usage: node tools/cli/gfem-series.js project.json study-id new-directory')
 const stat=fs.statSync(input)
 if(!stat.isFile()||stat.size>32*1024*1024)throw Error('Use a project file up to 32 MiB.')
 const project=P.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''))
 const {model,study}=P.resolve(project,+id)
 if(!['moving','thermal','impact','fsi','visco'].includes(study.kind)&&!(study.kind==='structural'&&model.transient))
  throw Error('Select a supported time-dependent study.')
 const render=renderer(model,study)
 const created=[],entries=[]
 let bytes=0,last=-Infinity
 function save(name,xml){
  bytes+=Buffer.byteLength(xml)
  if(bytes>maxBytes)throw Error('Series exceeds 512 MiB.')
  const file=path.join(output,name)
  const fd=fs.openSync(file,'wx')
  created.push(file)
  try{fs.writeFileSync(fd,xml)}finally{fs.closeSync(fd)}
 }
 fs.mkdirSync(output)
 try{
  const result=P.execute(project,study.id,undefined,frame=>{
   const {at}=frame
   if(!Number.isFinite(at)||at<=last)throw Error('Expected strictly increasing times.')
   if(entries.length>=50000)throw Error('Series exceeds 50000 frames.')
   last=at
   const file='frame-'+String(entries.length).padStart(5,'0')+'.vtu'
   save(file,render(frame))
   entries.push(`<DataSet timestep="${at}" group="" part="0" file="${file}"/>`)
  })
  if(result.summary.converged===false)throw Error('Study did not converge.')
  if(entries.length<2)throw Error('Study emitted fewer than two frames.')
  save('study.pvd',`<?xml version="1.0"?>
<VTKFile type="Collection" version="0.1" byte_order="LittleEndian">
<Collection>
${entries.join('\n')}
</Collection></VTKFile>
`)
  return {frames:entries.length,bytes,warning:result.warning}
 }catch(error){
  // Never remove an unrelated file that appeared during the solve.
  for(const file of created)try{fs.unlinkSync(file)}catch{}
  try{fs.rmdirSync(output)}catch{}
  throw error
 }
}
if(require.main===module){
 try{
  const {frames,bytes,warning}=main(process.argv.slice(2))
  console.log(`Wrote ${frames} frames (${bytes} bytes) to ${path.join(process.argv[4],'study.pvd')}`)
  if(warning)console.warn(warning)
 }catch(error){console.error(error.message);process.exitCode=1}
}
module.exports=main

