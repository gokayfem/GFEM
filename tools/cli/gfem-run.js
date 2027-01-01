// Local input only. No evaluation of expressions, scripts or URLs from cases.
'use strict'
const P=require('../../src/project/project'),cli=require('./cli-args')
const usage='Usage: node tools/cli/gfem-run.js project.json [study-id] [new-result.json] [--native]'
function main(argv){
 const {args:[filename,id,output],native}=cli.parse(argv,usage,{min:1,max:3,native:true})
 const study=id===undefined?undefined:cli.studyId(id)
 if(output)cli.newOutput(output)
 const p=P.parse(cli.input(filename,undefined,'Maximum project size is 32 MiB.').toString('utf8').replace(/^\uFEFF/,''))
 if(id===undefined){
  console.log(JSON.stringify(p.studies.map(({id,part,kind,name})=>({id,part,kind,name})),null,2))
  return
 }
 const rt=native?require('../../src/solver/native-elements')():undefined
 try{
  const result=P.execute(p,study,rt)
  const text=JSON.stringify({project:p,study,result})+'\n'
  if(output)cli.writeNew(output,text)
  else process.stdout.write(text)
  if(result.summary.converged===false)process.exitCode=cli.MISSED
 }finally{rt?.close()}
}
if(require.main===module)cli.run(usage,main)
module.exports=main
