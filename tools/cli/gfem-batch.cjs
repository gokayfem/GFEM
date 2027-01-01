'use strict'
const fs=require('node:fs')
const P=require('../../src/project/project')
const maxBytes=512*1024*1024

function main(args){
 const native=args.at(-1)==='--native'
 const [input,output,...tokens]=native?args.slice(0,-1):args
 if(!input||!output||!tokens.length||tokens.length>64||output.startsWith('--'))
  throw Error('Usage: node tools/cli/gfem-batch.cjs project.json new-results.json study-id [study-id ...] [--native] (1 to 64 runs)')
 const ids=tokens.map(token=>{
  if(!/^[1-9][0-9]*$/.test(token)||!Number.isSafeInteger(Number(token)))throw Error('Invalid study ID: '+token)
  return Number(token)
 })
 const start=performance.now()
 const stat=fs.statSync(input)
 if(!stat.isFile()||stat.size>32*1024*1024)throw Error('Use a project file up to 32 MiB.')
 const project=P.snapshot(P.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'')))
 for(const id of ids)if(!project.studies.some(s=>s.id===id))throw Error('Unknown study ID: '+id)

 const fd=fs.openSync(output,'wx')
 let bytes=0,missed=false,reused=0
 function write(text){
  bytes+=Buffer.byteLength(text)
  if(bytes>maxBytes)throw Error('Batch output exceeds 512 MiB.')
  fs.writeFileSync(fd,text)
 }
 try{
  let rt
  try{
   if(native)rt=require('../../src/solver/native-elements')()
   const session=P.runner(rt)
   const backend=native?'native':'wasm'
   write('{"backend":"'+backend+'","project":'+JSON.stringify(project)+',"runs":[')
   for(const [i,study] of ids.entries()){
    try{
     const begin=performance.now()
     const result=session.execute(project,study)
     const elapsedMs=performance.now()-begin,stats=session.stats
     if(stats?.reused)reused++
     if(result.summary.converged===false)missed=true
     write((i?',':'')+JSON.stringify({study,elapsedMs,stats,result}))
    }catch(e){throw Error('Run '+(i+1)+' (study '+study+'): '+e.message,{cause:e})}
   }
   write(']}\n')
  }finally{
   try{rt?.close()}finally{fs.closeSync(fd)}
  }
 }catch(error){
  try{fs.unlinkSync(output)}catch{}
  throw error
 }
 return {runs:ids.length,reused,bytes,elapsedMs:performance.now()-start,missed}
}
if(require.main===module){
 try{
  const summary=main(process.argv.slice(2))
  console.log(JSON.stringify(summary))
  if(summary.missed)process.exitCode=2
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports=main

