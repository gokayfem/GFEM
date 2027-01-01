// Local input only. No evaluation of expressions, scripts or URLs from cases.
'use strict'
const P=require('../../src/project/project'),fs=require('node:fs')
function main(args){
 const native=args.at(-1)==='--native'
 if(native)args.pop()
 if(!args[0]||args.length>3)throw Error('Usage: node tools/cli/gfem-run.js project.json [study-id] [new-result.json] [--native]')
 const [filename,id,output]=args
 if(fs.statSync(filename).size>32*1024*1024)throw Error('Maximum project size is 32 MiB.')
 const p=P.parse(fs.readFileSync(filename,'utf8').replace(/^\uFEFF/,''))
 if(id===undefined){
  console.log(JSON.stringify(p.studies.map(({id,part,kind,name})=>({id,part,kind,name})),null,2))
  return
 }
 const rt=native?require('../../src/solver/native-elements')():undefined
 try{
  const result=P.execute(p,Number(id),rt)
  const text=JSON.stringify({project:p,study:Number(id),result})+'\n'
  if(output)fs.writeFileSync(output,text,{flag:'wx'})
  else process.stdout.write(text)
  if(result.summary.converged===false)process.exitCode=2
 }finally{rt?.close()}
}
if(require.main===module){
 try{main(process.argv.slice(2))}
 catch(e){console.error(e.message);process.exitCode=1}
}
module.exports=main
