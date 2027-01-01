// Studio exports use mm, N, s (density in tonnes/mm³).
function toNative(p,s){
 if(!s||s.blocked) throw Error("Resolve support and validation errors first")
 const {X,H,material}=s.m
 const version=(s.joint?"GFEM2":"GFEM1")+(s.hexI?"I":"")
 const lines=[version+" "+X.length+" "+H.length,...X.map(a=>a.join(" ")),
 ...H.map((h,i)=>[...h,...material[i]].join(" ")),
 ...s.f.flat().map((f,i)=>[s.fix[i],s.prescribed[i],f].join(" "))]
 if(s.joint){
  if(s.joint.length!==7*X.length||s.prescribed.some(v=>v!==0))throw Error("Invalid joint data or nonzero prescribed motion")
  for(let i=0;i<X.length;i++)lines.push(s.joint.subarray(7*i,7*i+7).join(" "))
 }
 return lines.join("\n")+"\n"
}
if(typeof module!=='undefined'){
 module.exports=toNative
 if(require.main===module){
  const args=process.argv.slice(2),[input='0',n]=args
  const usage='Usage: node src/io/case.js [preset 0-11 | case.json] [divisions 4|8|12|24|48|96]'
  const file=/\.json$/i.test(input)
  if(args.length===1&&(input==='--help'||input==='-h'))console.log(usage)
  else if(args.length>2||!file&&!/^(?:\d|1[01])$/.test(input)||n!==undefined&&!/^(?:4|8|12|24|48|96)$/.test(n)){
   console.error('Invalid arguments: '+args.join(' ')+'\n'+usage)
   process.exitCode=1
  }else{
   const {preset,solve}=require('../models/model')
   const p=file?JSON.parse(require('fs').readFileSync(input)):preset(Number(input))
   if(n)p.n=Number(n)
   process.stdout.write(toNative(p,solve(p)))
  }
 }
}
