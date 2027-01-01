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
  const {preset,solve}=require('../models/model')
  const p=process.argv[2]?.endsWith('.json')?JSON.parse(require('fs').readFileSync(process.argv[2])):preset(Number(process.argv[2]||0))
  if(process.argv[3])p.n=Number(process.argv[3])
  process.stdout.write(toNative(p,solve(p)))
 }
}
