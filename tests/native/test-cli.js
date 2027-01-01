"use strict"
const {solve,preset}=require('../../src/models/model'), toNative=require('../../src/io/case'), toVTU=require('../../src/io/vtu')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gfem-'))
const file=path.join(dir,'bar.gfem')
const exe=path.join(__dirname,'../../native',process.platform==='win32'?'gfem.exe':'gfem')
function run(text,k=1){
 fs.writeFileSync(file,text)
 const r=spawnSync(exe,[file,'--benchmark',String(k)],{encoding:'utf8'})
 if(r.error)throw r.error
 return r
}
try{
 const two={...preset(1),nu:0,tip:{E:35,nu:0,rho:1500,alpha:12}}
 const u=solve(two).U.at(-1)[0]
 assert(Math.abs(u-10*(60/70000+60/35000))<1e-10)
 const extras=[7,8,9,10,11].map(i=>({...preset(i),n:4}))
 // Eccentric bending, a driven pin and a compliant bushing exercise both
 // enhanced deck formats with nonuniform strain.
 const enhanced=[2,8,11].map(i=>({...preset(i),n:4,hexI:true}))
 let jointText
 const legacy=new Set()
 for(const p of [preset(0),preset(1),preset(2),preset(3),two,{...preset(0),n:96},preset(6),...enhanced,...extras]){
  const r=solve(p)
  const text=toNative(p,r)
  const hasJoint=p.bc==="pin"||p.bc==="bushing"
  assert.equal(Boolean(r.joint),hasJoint)
  const format=(hasJoint?"GFEM2":"GFEM1")+(p.hexI?"I":"")
  assert.equal(text.split(" ",1)[0],format)
  assert(toVTU(r).includes('sigma_zz_gp_MPa'))
  const repeats=p.n===96?200:r.joint?2:1
  const {status,stdout,stderr}=run(text,repeats)
  assert.equal(status,0,stderr)
  if(!legacy.has(format)){
   const old=run(text.replace(/^GFEM/,'FORGE'),repeats)
   assert.equal(old.status,0,old.stderr)
   assert.equal(old.stdout,stdout)
   legacy.add(format)
  }
  const solidEnergy=+/\benergy=(\S+)/.exec(stderr)[1]
  assert.ok(Math.abs(solidEnergy-r.energy)<=1e-7*Math.max(1,r.energy),format+" solid energy")
  const lines=stdout.trim().split(/\r?\n/).slice(1)
  assert.equal(lines.length,r.U.length)
  for(let i=0;i<lines.length;i++){
   const a=lines[i].split(',').map(Number), b=[i,...r.U[i],...r.R[i]]
   b.forEach((v,j)=>assert(Math.abs(v-a[j])<=1e-7*Math.max(1,Math.abs(v))))
  }
  if(r.joint){
   jointText=text
   let energy=0,active=0
   for(let i=0;i<r.U.length;i++){
    const [mode,c,s,kr,kt,kz,offset]=r.joint.subarray(i*7,i*7+7)
    const [x,y,z]=r.U[i],rad=c*x+s*y-offset,tan=c*y-s*x
    if(mode===1||mode===2&&rad<0){
     active++
     energy+=(kr*rad**2+kt*tan**2+kz*z**2)*0.5
    }
   }
   assert.equal(+/active_nodes=(\d+)/.exec(stderr)[1],active)
   const reported=+/joint_energy=(\S+)/.exec(stderr)[1]
   assert.ok(Math.abs(energy-reported)<=1e-7*Math.max(1,energy))
  }
  if(p.n===96)console.log(stderr.trim())
 }
 assert.equal(legacy.size,4)
 const text=toNative(two,solve(two))
 const unsupported=text.replace(/^[01] 0 /gm,'0 0 ')
 const rows=jointText.trim().split('\n')
 const [,nn,ne]=rows[0].split(' ').map(Number)
 const dof=1+nn+ne,joint=dof+3*nn
 const invalid=(i,line)=>rows.map((v,k)=>i===k?line:v).join('\n')
 for(const bad of ['GFEM1 1 1 0',text+' junk',text.replace('70000','NaN'),unsupported,
  text.replace('GFEM1','GFEM2'),jointText.replace('GFEM2','GFEM1'),
  invalid(dof,'1 1 0'),invalid(joint,'3 1 0 10 0 0 0'),invalid(joint,'2 0 0 10 0 0 0')]){
  const r=run(bad);assert.notEqual(r.status,0);assert.equal(r.stdout,'')
 }
 console.log('Native CLI vs WASM passed')
}finally{if(fs.existsSync(file))fs.unlinkSync(file); fs.rmdirSync(dir)}

