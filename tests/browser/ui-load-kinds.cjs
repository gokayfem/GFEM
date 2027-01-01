'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const P=require('../../src/project/project'),example=require('../../src/models/element-examples')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const errors=[]
  async function open(model){
   const p=P.empty('Load tests')
   P.addModel(p,model)
   const page=await browser.newPage({viewport:{width:1500,height:1020}})
   page.setDefaultTimeout(10000)
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(p=>localStorage.setItem('gfem-rotor-demo-v1',JSON.stringify(p)),p)
   await page.goto(pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../dist/GFEM.html'))).href+'#rotor')
   const q=k=>page.locator('#pj'+k)
   await q('details').click()
   await q('editLoads').click()
   return {
    field:label=>q('dialog').locator('div:not([hidden]) > label').getByLabel(label,{exact:true}),
    select:i=>q('LoadIndex').selectOption(String(i)),
    info:()=>q('dialog').innerText(),
    async verify(expected){
     await q('confirm').click()
     const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('gfem-rotor-demo-v1')))
     assert.deepEqual(saved.parts[0].model.loads,expected)
     await q('run').click()
     await q('status').filter({hasText:'Computed'}).waitFor()
     await page.close()
    }
   }
  }
  const frame=example('Frame2')
  frame.loads[0].vector=[0,10,0,0,0,20]
  frame.loads.push({kind:'nodal',nodes:[2,3],vector:[1]})
  const a=await open(frame)
  assert.ok(await a.field('Force Z · N per node').isDisabled())
  assert.ok(await a.field('Moment X · N·mm per node').isDisabled())
  await a.field('Moment Z · N·mm per node').fill('-30')
  await a.select(1)
  assert.match(await a.info(),/Selected nodes · 2/)
  assert.equal(await a.field('Moment Z · N·mm per node').isVisible(),false)
  await a.field('Force X · N per node').fill('5')
  await a.select(0)
  assert.equal(await a.field('Moment Z · N·mm per node').inputValue(),'-30')
  await a.verify([{...frame.loads[0],vector:[0,10,0,0,0,-30]},{...frame.loads[1],vector:[5]}])
  const solid=example('Hex8')
  solid.loads.push({kind:'pressure',group:'Tip',value:1,linear:[1,0,0,0]},
   {kind:'remote',group:'Tip',vector:[2,3,4],point:[120,0,0],moment:[1,2,3]},
   {kind:'nodal',group:'Tip',vector:[1,2]})
  const b=await open(solid)
  await b.field('Traction Y · MPa').fill('1.5')
  await b.select(1)
  await b.field('Pressure · MPa').fill('-2')
  await b.select(2)
  await b.field('Force X · N').fill('8')
  await b.select(3)
  assert.match(await b.info(),new RegExp('Selected nodes · '+new Set(solid.groups.Tip.flat()).size+'\\.'))
  await b.field('Force Z · N per node').fill('6')
  const [traction,pressure,remote,nodal]=solid.loads
  await b.verify([{...traction,vector:[1,1.5,0]},{...pressure,value:-2},{...remote,vector:[8,3,4]},{...nodal,vector:[1,2,6]}])
  assert.deepEqual(errors,[])
  console.log('Nodal forces, moments, active DOFs, group targets, traction, pressure and remote edits passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

