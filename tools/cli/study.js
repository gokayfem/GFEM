"use strict"
const fs=require('node:fs'),path=require('node:path')
const {readMSH}=require('../../src/io/msh'),{runImported}=require('../../src/mesh/imported'),toVTU=require('../../src/io/vtu')
const cli=require('./cli-args')
const usage='Usage: node tools/cli/study.js mesh.msh params.json new_output_directory'
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const array=n=>new Float64Array(n)

// Both halves of the symmetric consistent mass matrix contribute at supports.
function product(M,w,x){
 const y=array(x.length)
 for(let i=0;i<x.length;i++){
  y[i]+=M[i*w]*x[i]
  for(let d=1;d<w&&d<=i;d++){
   const a=M[i*w+d]
   y[i]+=a*x[i-d];y[i-d]+=a*x[i]
  }
 }
 return y
}
function study(mesh,config,directory){
 const created=[]
 let made=false
 function open(){fs.mkdirSync(directory);made=true}
 function save(file,data){
  const target=path.join(directory,file),fd=fs.openSync(target,'wx')
  created.push(target)
  try{fs.writeFileSync(fd,data)}finally{fs.closeSync(fd)}
 }
 try{return solve(mesh,config,directory,open,save)}
 catch(err){
  // Remove only what this run created.
  for(const file of created)try{fs.unlinkSync(file)}catch{}
  if(made)try{fs.rmdirSync(directory)}catch{}
  throw err
 }
}
function solve(mesh,config,directory,open,save){
 check(config&&typeof config==='object'&&!Array.isArray(config),'Expected an object at config.')
 const dynamic=config.dynamic||{}
 check(typeof dynamic==='object'&&!Array.isArray(dynamic),'Expected an object at config.dynamic.')
 for(const key of Object.keys(dynamic))
  check(['steps','dt','stride','curves'].includes(key),'Unsupported field config.dynamic.'+key+'.')
 const {steps,dt,stride,curves}=dynamic
 check(Number.isInteger(steps)&&steps>=1&&steps<=100000&&Number.isInteger(stride)&&stride>=1&&
  Number.isFinite(dt)&&dt>0&&Number.isFinite(dt*steps),'Invalid steps, stride or dt')
 check(Array.isArray(curves)&&curves.length===config.loads?.length,'Supply one curve per load')
 for(const c of curves){
  check(Array.isArray(c)&&c.length>=2&&c.every((p,j)=>Array.isArray(p)&&p.length===2&&
   Number.isInteger(p[0])&&Number.isFinite(p[1])&&(j?p[0]>c[j-1][0]:p[0]===0&&p[1]===0))&&
   c.at(-1)[0]===steps,'Expected increasing [step, multiplier] knots from [0,0] through the final step')
 }
 check(!fs.existsSync(directory),'Output directory already exists')
 cli.newOutput(directory)
 const runtime=require('../../src/solver/bridge')(fs.readFileSync(path.join(__dirname,'../../native/gfem.wasm')))
 const {m,patterns,fixed,prescribed,k,mass,h,props,g,vectors,bandwidth:w}=runImported(runtime,mesh,config,{assembleDynamic:true})
 check(m.material.every(p=>p[2]===0&&p[3]>0)&&!prescribed.some(v=>v!==0),
  'Dynamics requires positive density, zero eigenstrain and homogeneous supports')
 const n=fixed.length,size=n*(steps+1),frames=1+Math.ceil(steps/stride)
 check(size<=3e6&&size*w<=2e8&&frames<=1000&&frames*(n+4*m.H.length)<=5e5,'Study too large. Reduce mesh or steps, or increase stride.')
 const forces=array(size),states=array(3*size)
 curves.forEach((curve,l)=>{
  const f=patterns[l]
  for(let j=1;j<curve.length;j++){
   const [a,x]=curve[j-1],[b,y]=curve[j]
   for(let t=a+1;t<=b;t++){
    const s=(t-a)/(b-a),factor=(1-s)*x+s*y
    for(let i=0;i<n;i++)forces[t*n+i]+=factor*f[i]
   }
  }
 })
 runtime.call('gfem_dynamic',k,mass,fixed,forces,dt,states)
 open()
 const entries=[],csv=['step,time_s,work_Nmm,kinetic_Nmm,strain_Nmm,error_Nmm,free_residual_N,Rx_N,Ry_N,Rz_N']
 let work=0,total=0,maxError=0
 for(let t=0;t<=steps;t++){
  const j=3*n*t,u=states.subarray(j,j+n),f=forces.subarray(t*n,(t+1)*n)
  // Average acceleration gives an exact discrete work identity for linear elasticity.
  if(t)for(let i=0;i<n;i++){
   const dw=.5*(f[i]+forces[(t-1)*n+i])*(u[i]-states[j-3*n+i])
   work+=dw;total+=Math.abs(dw)
  }
  if(t%stride&&t!==steps)continue
  const v=states.subarray(j+n,j+2*n),a=states.subarray(j+2*n,j+3*n)
  const r=array(n),samples=array(64*m.H.length+1)
  runtime.call('gfem_sample',h,props,g,u,r,samples)
  const inertia=product(mass,w,a),momentum=product(mass,w,v),reaction=[0,0,0]
  let kinetic=0,res=0,scale=0
  for(let i=0;i<n;i++){
   kinetic+=.5*v[i]*momentum[i]
   scale+=Math.abs(f[i])+Math.abs(inertia[i])+Math.abs(r[i])
   r[i]+=inertia[i]-f[i]
   if(fixed[i])reaction[i%3]+=r[i]
   else{res=Math.hypot(res,r[i]);r[i]=0}
  }
  const strain=samples.at(-1),error=kinetic+strain-work
  check(Number.isFinite(scale)&&res<=1e-7*Math.max(1e-12,scale),'Equilibrium failed at step '+t)
  check(Number.isFinite(total)&&Math.abs(error)<=1e-7*Math.max(1e-12,total),'Energy balance failed at step '+t)
  maxError=Math.max(maxError,Math.abs(error))
  const file='step-'+t+'.vtu',vm=Array.from({length:8*m.H.length},(_,i)=>samples[8*i+6])
  save(file,toVTU({m,U:vectors(u),V:vectors(v),A:vectors(a),R:vectors(r),f:vectors(f),samples,vm}))
  entries.push('<DataSet timestep="'+t*dt+'" part="0" file="'+file+'"/>')
  csv.push([t,t*dt,work,kinetic,strain,error,res,...reaction].join(','))
 }
 save('balance.csv',csv.join('\n')+'\n')
 save('study.pvd','<?xml version="1.0"?><VTKFile type="Collection" version="0.1" byte_order="LittleEndian"><Collection>\n'+entries.join('\n')+'\n</Collection></VTKFile>\n')
 return {frames,maxError_Nmm:maxError}
}
module.exports={study}
if(require.main===module)cli.run(usage,args=>{
 const [mesh,json,out]=cli.parse(args,usage,{min:3}).args
 const source=cli.input(mesh,16*1024**2,'Input file too large').toString('utf8')
 const config=cli.input(json,1024**2,'Input file too large').toString('utf8').replace(/^\uFEFF/,'')
 console.log(study(readMSH(source),JSON.parse(config),out))
})
