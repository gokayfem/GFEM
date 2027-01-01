'use strict'
// Compare a saved build with the current one after rebuilding:
// node tests/native/test-wasm-parity.cjs SAVED_DIR [REBUILT_DIR]
// Each directory holds gfem.wasm and gfem.h. Headers must match. The modules
// may differ in bytes when their exports and reference outputs agree.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const v8=require('node:v8')
const {spawnSync}=require('node:child_process')
const tolerance=1e-7
const src=name=>require('../../src/'+name)

function reference(file){
 const bytes=fs.readFileSync(file),make=src('solver/bridge')
 // Route every model through the module under test.
 const id=require.resolve('../../src/solver/wasm-runtime')
 require.cache[id]={id,filename:id,loaded:true,exports:()=>make(bytes)}
 const rt=make(bytes),F=Float64Array,U=Uint32Array,out={}
 const call=(name,...args)=>{rt.call('gfem_'+name,...args);return args.filter(a=>ArrayBuffer.isView(a))}
 const status=(name,...args)=>{try{rt.call('gfem_'+name,...args);return 'ok'}catch(e){return e.message}}

 // Kernels called directly.
 const x=F.from({length:24},(_,i)=>(Math.floor(i/3)>>(i%3))&1),h=U.from({length:8},(_,i)=>i)
 const fix=U.from(x,(v,i)=>+(i%3===0&&!v||[1,2,5,8].includes(i)))
 const props=F.of(210000,.3,1e-4,7.85e-9),k=new F(576),mass=new F(576),b=new F(24),g=new F(200)
 out.mobility=[status('mobility',x,h,new U(24)),status('mobility',x,h,fix)]
 out.build=call('build',x,h,props,k,mass,b,g)
 const fac=new F(576),u=new F(24),force=F.from(x,(v,i)=>i%3===0?v*50:i%3===2?-v*10:0)
 out.prepare=call('prepare',k,fix,fac)
 out.rhs=call('rhs',k,fac,fix,b,force,new F(24),u)
 out.sample=call('sample',h,props,g,u,new F(24),new F(65))
 const history=F.from({length:24*12},(_,i)=>force[i%24]*(i/24|0)/11)
 out.dynamic=call('dynamic',k,mass,fix,history,1e-6,new F(24*36))
 const axis=F.from(x,(v,i)=>i%3===0?v/2:0)
 out.stop=call('stop',k,mass,fix,history,1e-6,F.of(...axis,1e-5,1e5),new F(24*36))
 out.thermal=call('thermal',h,g,F.of(3,4),U.of(1,0,0,0,0,0,0,0),F.from({length:8},(_,i)=>20+i),new F(8).fill(1),F.of(.25,.7),new F(48))
 out.radial=call('radial',F.of(.3,2),new F(9))
 out.relax=call('relax',F.of(2,3,1,1,5),F.of(0,1,2,4),F.of(0,1,1,.5),new F(4))
 out.cycle=call('cycle',F.of(100,1,10,.5),F.of(.02,.01,-.02,.03),new F(12))
 const steps=[.001,.004,0,-.003].map(v=>({force:new F(24),prescribed:F.from(x,(c,i)=>i%3===0?c*v:0)}))
 out.plastic=src('solver/newton')(rt,x,h,F.of(200000,.3,250,2000),U.from(x,(v,i)=>+(!v||i%3===0)),steps)
 out.surface=call('surface',F.of(0,0,0,2,0,0,0,3,1,0,0,0),U.of(0,1,2,0,0,3),new F(10))

 // Brick presets cover loads, bearings, joints and enhanced bricks.
 const model=src('models/model')
 for(const i of [0,1,2,3,6,7,8,9,10,11]){
  out['preset'+i]=model.solve({...model.preset(i),n:4})
  if([2,8,11].includes(i))out['preset'+i+'I']=model.solve({...model.preset(i),n:4,hexI:true})
 }

 // Element library, contact and modal cases.
 const {solve,types}=src('mechanics/elements'),example=src('models/element-examples')
 for(const type of Object.keys(types))for(const mode of types[type].dim===2?['stress','strain','axisym']:['stress']){
  const m=example(type,mode)
  out[type+'.'+mode]=solve(m,rt)
  out[type+'.'+mode+'.sparse']=solve({...m,solver:'sparse'},rt)
 }
 for(const solver of ['pcg','pcg-mg','pcg-schwarz'])out[solver]=solve({...src('mesh/stress-refine').example(),solver},rt)
 const advanced=src('models/advanced-examples'),contact=src('models/contact-examples'),lug=require('../../examples/lug.json')
 for(const [name,m] of Object.entries(advanced))out['advanced.'+name]=solve(m,rt)
 out.multiplier=solve({...advanced.arm,solver:'multiplier'},rt)
 out.modes=solve(src('models/modal-example')(),rt)
 out.twoLoads=solve(contact.twoLoads(),rt)
 out.hardPin=solve(contact.hardPin(lug),rt)
 out.friction=solve({...contact.hardPin(lug),contact:{method:'hard',friction:.3}},rt)
 out.slider=solve(src('models/slider')(),rt)

 // Project studies.
 const P=src('project/project')
 for(const kind of Object.keys(P.types)){
  const {model,options}=P.example(kind),p=P.empty()
  out['project.'+kind]=P.execute(p,P.addModel(p,model,kind,options),rt)
 }

 // Particle and surface fields.
 for(const scheme of ['WCSPH','PBF','DFSPH']){
  const pos=[],vel=[]
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let l=0;l<4;l++){
   pos.push(.09*i+.005*j,.09*j,.09*l);vel.push(-.1*i,.05*l,.1*j)
  }
  const sim=src('fluids/sph')({scheme,box:[[-1,-1,-1],[1,1,1]],spacing:.1,rho0:1000,soundSpeed:18,
   nu:.001,gravity:[0,0,-9.81],dt:.001,iterations:5,fluid:64,x:pos,v:vel},rt)
  for(let i=0;i<5;i++)sim.step()
  out[scheme]=sim.snapshot()
  sim.close()
 }
 const mesh=src('mesh/surface-examples')().saddle
 const {vertices,faces,stats}=src('mesh/surface')(mesh,{mode:'quad',length:mesh.length},rt)
 out.remesh={vertices,faces,stats}
 return out
}

let worst=0,count=0
function compare(a,b,label){
 if(typeof a==='number'&&typeof b==='number'){
  count++
  if(Object.is(a,b)||a===b)return
  const error=Math.abs(a-b)/Math.max(1,Math.abs(a),Math.abs(b))
  assert(error<tolerance,`${label}: saved ${a}, rebuilt ${b}`)
  worst=Math.max(worst,error)
 }else if(a&&b&&typeof a==='object'&&typeof b==='object'){
  if(a instanceof Map||a instanceof Set)return compare([...a],b instanceof a.constructor?[...b]:b,label)
  const keys=Object.keys(a)
  assert.deepEqual(Object.keys(b),keys,label+' fields')
  for(const key of keys)compare(a[key],b[key],label+'.'+key)
 }else assert.equal(b,a,label)
}

function main([saved,rebuilt=path.join(__dirname,'../../native')]){
 if(!saved)throw Error('Usage: node tests/native/test-wasm-parity.cjs SAVED_DIR [REBUILT_DIR]')
 const header=dir=>fs.readFileSync(path.join(dir,'gfem.h'),'utf8').replace(/\r\n?/g,'\n')
 assert.equal(header(rebuilt),header(saved),'Regenerated gfem.h differs from the saved header')
 const exportsOf=dir=>WebAssembly.Module.exports(new WebAssembly.Module(fs.readFileSync(path.join(dir,'gfem.wasm'))))
  .map(e=>e.kind+' '+e.name).sort()
 assert.deepEqual(exportsOf(rebuilt),exportsOf(saved),'WebAssembly exports differ')
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gfem-parity-'))
 try{
  const run=(dir,name)=>{
   const file=path.join(tmp,name)
   const r=spawnSync(process.execPath,[__filename,'--emit',path.resolve(dir,'gfem.wasm'),file],{stdio:'inherit'})
   if(r.error)throw r.error
   assert.equal(r.status,0,'Reference cases failed for '+dir)
   return v8.deserialize(fs.readFileSync(file))
  }
  const a=run(saved,'saved'),b=run(rebuilt,'rebuilt')
  compare(a,b,'result')
  console.log(`Saved and rebuilt modules agree on ${Object.keys(a).length} cases and ${count} values. Max scaled difference ${worst}.`)
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}

const args=process.argv.slice(2)
if(args[0]==='--emit')fs.writeFileSync(args[2],v8.serialize(reference(args[1])))
else main(args)
