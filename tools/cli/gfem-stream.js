'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {randomUUID,createHash}=require('node:crypto')
const P=require('../../src/project/project')

function encode(key,value){
 if(typeof value==='number'&&!Number.isFinite(value))throw Error('Nonfinite result in '+key)
 return ArrayBuffer.isView(value)?Array.from(value):value
}

// Blocking writes put backpressure directly on the synchronous solver.
function publish(output,produce){
 if(fs.existsSync(output))throw Error('Output already exists. Choose a new file.')
 const temp=path.join(path.dirname(output),'.gfem-'+randomUUID()+'.tmp')
 const fd=fs.openSync(temp,'wx',0o600)
 function write(record){
  const bytes=Buffer.from(JSON.stringify(record,encode)+'\n')
  for(let offset=0;offset<bytes.length;){
   const n=fs.writeSync(fd,bytes,offset,bytes.length-offset)
   if(!n)throw Error('Unable to finish writing field data.')
   offset+=n
  }
 }
 try{
  let result
  try{
   result=produce(write)
   fs.fsyncSync(fd)
  }finally{fs.closeSync(fd)}
  // Unlike rename, link fails if another writer created the target meanwhile.
  fs.linkSync(temp,output)
  return result
 }finally{fs.unlinkSync(temp)}
}

function main(args){
 const native=args.at(-1)==='--native'
 const [filename,id,output]=args
 if(args.length!==(native?4:3)||!Number.isSafeInteger(Number(id))||Number(id)<1||!output)
  throw Error('Usage: node tools/cli/gfem-stream.js project.json study-id new-fields.ndjson [--native]')
 const stat=fs.statSync(filename)
 if(!stat.isFile()||stat.size>32*1024*1024)throw Error('Use a project file up to 32 MiB.')
 const input=fs.readFileSync(filename)
 const project=P.parse(input.toString('utf8').replace(/^\uFEFF/,''))
 const {study,model}=P.resolve(project,Number(id))
 return publish(output,write=>{
  const runtime=native?'gfem.dll':'gfem.wasm'
  const digest=data=>createHash('sha256').update(data).digest('hex')
  const binary=fs.readFileSync(path.join(__dirname,'../../native',runtime))
  const rt=native?require('../../src/solver/native-elements')():require('../../src/solver/bridge')(binary)
  try{
   write({type:'header',format:'gfem-fields',version:1,study:study.id,kind:study.kind,
    units:project.units,nodes:model.nodes.length,elements:model.elements.length,
    source:path.basename(filename),sourceSHA256:digest(input),runtime,runtimeSHA256:digest(binary),project})
   let frames=0
   const result=P.execute(project,study.id,rt,frame=>{
    write({type:'frame',index:frames,...frame})
    frames++
   })
   if(result.summary.converged===false)throw Error('Study did not converge.')
   if(!frames)throw Error('Study emitted no field frames. Use tools/cli/gfem-run.js for a single result.')
   const {summary,warning,abscissa='Time · s'}=result
   write({type:'end',frames,abscissa,summary,warning})
   return {frames,abscissa,warning}
  }finally{rt.close?.()}
 })
}
if(require.main===module){
 try{
  const {frames,abscissa,warning}=main(process.argv.slice(2))
  console.log(`Wrote ${frames} frames (${abscissa}) to ${process.argv[4]}`)
  if(warning)console.warn(warning)
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports=main
