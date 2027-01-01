'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict')

async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1500,height:1020}}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../dist/GFEM.html'))).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  await page.locator('#pjmag').selectOption('1')
  const checks=await page.evaluate(()=>{
   const source=GFEMSources.project()
   if(!source.liveLoad||source.factor!==1||source.frames!==1)throw Error('Expected static displacement source')
   const model=structuredClone(gfemRotor)
   const id=(x,y,z)=>[Math.fround(x),Math.fround(y),Math.fround(z)].join(',')
   const byPosition=new Map(model.nodes.map((p,i)=>[id(...p),i]))
   const vertices=source.get().triangles
   const matches=new Map()
   for(let i=0;i<vertices.length;i+=8){
    const n=byPosition.get(id(vertices[i],vertices[i+1],vertices[i+2]))
    if(n!=null)matches.set(n,i)
   }
   const expected=new Set(Object.values(model.groups).flat(2))
   for(const n of expected)if(!matches.has(n))throw Error('Missing rotor surface node '+n)
   const study={kind:'structural',options:{}}
   const p=GFEMProject.empty(),key=GFEMProject.addModel(p,model)
   const result=GFEMProject.execute(p,key)
   if(!gfemCanScaleLoad({study,model},result))throw Error('Expected direct linear response')
   for(const patch of [{temperature:1},{material:2},{kind:'harmonic'},{options:{pressureMaps:[]}}])
    if(gfemCanScaleLoad({model,study:{...study,...patch}},result))throw Error('Accepted unsupported study')
   for(const patch of [{gravity:[1,0,0]},{equations:[{}]},{steps:{}},{transient:{}},{contact:{}},{obstacles:[{}]},
    {materials:{Steel:{plastic:{}}}},{props:{eigen:.1}},{elements:[{type:'Tet10',props:{eigen:.01}}]},
    {supports:[{values:[0,.1,0]}]},{loads:[{kind:'pressure',value:1}]}])
    if(gfemCanScaleLoad({study,model:{...model,...patch}},result))throw Error('Accepted '+JSON.stringify(patch))
   if(gfemCanScaleLoad({model,study},null))throw Error('Accepted unsolved model')
   return [0,.37,2].map(scale=>{
    model.loads[0].vector=gfemRotor.loads[0].vector.map(x=>x*scale)
    const fresh=ElementLibrary.solve(model)
    let peak=0,nodalError=0,displayError=0
    fresh.U.forEach((u,n)=>{
     peak=Math.max(peak,Math.hypot(...u.slice(0,3)))
     for(let k=0;k<3;k++)nodalError=Math.max(nodalError,Math.abs(u[k]-scale*result.U[n][k]))
    })
    for(const [n,i] of matches){
     for(let k=0;k<3;k++)displayError=Math.max(displayError,Math.abs(scale*vertices[i+3+k]-fresh.U[n][k]))
     const value=source.lo+(source.hi-source.lo)*vertices[i+6]
     displayError=Math.max(displayError,Math.abs(scale*value-Math.hypot(...fresh.U[n].slice(0,3))))
    }
    return {scale,surfaceNodes:matches.size,nodalError,displayError,rangeError:Math.abs(peak-scale*source.hi)}
   })
  })
  console.table(checks)
  for(const r of checks){
   assert.ok(r.surfaceNodes>1000)
   assert.ok(r.nodalError<1e-9&&r.rangeError<1e-9&&r.displayError<1e-7)
  }
  for(const field of ['vm','bc']){
   await page.locator('#pjfield').selectOption(field)
   assert.equal(await page.evaluate(()=>GFEMSources.project().liveLoad),false)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
