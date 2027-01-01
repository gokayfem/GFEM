'use strict'
const openModel=require('./open-model.cjs')
// Run after build-web.js, with the same Playwright configuration as ui-smoke.
// Optional first argument: path to the HTML bundle to test.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {buffer}=require('node:stream/consumers')
const {demoMSH}=require('../../src/io/msh')
const planar=['Tri3','Tri6','Quad4','Quad8','Quad9']
const others=['Tet4','Tet10','Hex8','Hex8I','Hex20','Hex27','Wedge6','Wedge15','Wedge18',
 'Pyramid5','Pyramid13','Pyramid14','Truss2','Truss3','Beam2','BeamT2','Frame2','Bushing2','Spring2','Ground1',
 'Shell3','Shell4','Mem3','Mem6','Mem4','Mem8','Mem9','Mixed']
const close=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol*Math.max(1,Math.abs(b)),a+' != '+b)

async function run(){
 const channel=process.env.BROWSER_CHANNEL || 'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,
  args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
  const errors=[]
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>errors.push(e.stack))
  page.on('dialog',async dialog=>{errors.push(dialog.message());await dialog.dismiss()})
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const loc=id=>page.locator('#el'+id)
  const click=id=>loc(id).click()
  const tab=id=>page.locator('#elsettings [data-model='+id+']').click()
  const select=(id,value)=>loc(id).selectOption(value)
  const read=()=>loc('status').innerText()
  const bc=loc('bc')
  const menu=(name,i=0)=>bc.getByRole('combobox',{name,exact:true}).nth(i)
  const edit=async(input,value)=>{await input.fill(String(value));await input.press('Tab')}
  const download=async(id,ext)=>{
   const [file]=await Promise.all([page.waitForEvent('download'),click(id)])
   assert(file.suggestedFilename().endsWith('.'+ext))
   return (await buffer(await file.createReadStream())).toString('utf8')
  }
  const results=async()=>JSON.parse(await download('results','json'))
  const open=async(name,content,title)=>{
   const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('open')])
   await chooser.setFiles({name,mimeType:'text/plain',buffer:Buffer.from(content)})
   await page.waitForFunction(t=>document.querySelector('#eltitle').textContent===t,title)
  }
  const state=async solved=>{
   const message=await read()
   assert.equal(/^Solved\b/i.test(message),solved,message)
   for(const id of ['results','meshOut'])assert.equal(await loc(id).isEnabled(),solved,id)
   if(solved){
    const values=await loc('data').innerText()
    assert.match(values,/strain energy/i)
    assert.doesNotMatch(values,/NaN|Infinity/)
   }
  }
  const newExample=async name=>{await openModel(page,name,'elements');await state(true)}
  // Exercise the bundled public solver independently of the status bar.
  // A free body with no load also has a zero-residual displacement field.
  // It must be rejected just as reliably as one carrying the preset load.
  let rejected=0
  const mechanisms=async()=>{
   const checks=await page.evaluate(()=>{
    const model=JSON.parse(document.querySelector('#elsource').value)
    const trySolve=(supports,loads)=>{
     try{ElementLibrary.solve({...model,supports,loads});return 'accepted'}
     catch(e){return e.message}
    }
    return {
     name:model.type||model.name, mode:model.mode,
     free:trySolve([],[]), loaded:trySolve([],model.loads),
     partial:trySolve([{nodes:[0],values:[0]}],[])
    }
   })
   for(const key of ['free','loaded','partial'])
    assert.match(checks[key],/singular|unrestrained|rigid|mechanism/i,
     [checks.name,checks.mode,key,checks[key]].join(' '))
   rejected+=3
  }
  await page.locator('#pages [data-page=elements]').click()
  assert.equal(await page.locator('main > section:visible').count(),1)
  await state(true)
  assert.equal(await loc('type').inputValue(),'Lug')
  const lug=await results()
  assert(lug.model.elements.every(e=>e.type==='Tet10'))
  assert(lug.model.groups['Upper bore'].length>1)
  const sumZ=a=>a.reduce((s,f)=>s+f[2],0)
  close(sumZ(lug.result.f),16958.60688)
  close(sumZ(lug.result.R),-sumZ(lug.result.f))
  await mechanisms()

  // Exercise each fixture through the public controls, including switching
  // every planar element between stress, strain and axisymmetric formulations.
  for(const type of others){
   await newExample(type)
   assert(await loc('mode').isHidden())
   assert.equal(JSON.parse(await loc('source').inputValue()).type,type)
   await mechanisms()
  }
  for(const type of planar){
   await newExample(type)
   assert(await loc('mode').isVisible())
   for(const mode of ['axisym','strain','stress']){
    await select('mode',mode)
    await state(true)
    const model=JSON.parse(await loc('source').inputValue())
    assert.equal(model.mode,mode)
    assert.equal(model.elements[0].type,type)
    await mechanisms()
   }
  }
  const volumeStrain=()=>loc('props').getByRole('combobox',{name:'Volume strain'})
  for(const [type,mode] of [['Hex8','stress'],['Quad4','strain'],['Quad4','axisym']]){
   await newExample(type)
   if(type==='Quad4')await select('mode',mode)
   assert.equal(await volumeStrain().inputValue(),'local')
   // A large bulk modulus makes differences in volumetric energy visible.
   await edit(loc('props').getByRole('spinbutton',{name:'Poisson ratio'}),.49)
   await click('solve');await state(true)
   const local=await results()
   await volumeStrain().selectOption('mean')
   await state(false)
   await click('solve');await state(true)
   const mean=await results()
   assert.equal(mean.model.props.bbar,true)
   assert(mean.result.energy>local.result.energy,type+' '+mode+' compliance')
   await mechanisms()
   await volumeStrain().selectOption('local')
   await state(false)
   await click('solve');await state(true)
   const restored=await results()
   assert(!restored.model.props.bbar)
   close(restored.result.energy,local.result.energy)
  }
  await newExample('Tube')
  close((await results()).result.U[0][0],.002854021,1e-9)
  await mechanisms()
  await volumeStrain().selectOption('local')
  await click('solve');await state(true)
  close((await results()).result.U[0][0],.000566971,1e-9)
  assert.equal(rejected,144)
  console.log('Elements: 42 base and 3 mean-dilatation formulations, mixed frame, pressure cylinder and lifting lug solved; '+rejected+' underconstrained cases rejected')

  // Same brick mesh and boundary conditions, with and without internal modes.
  await newExample('Hex8')
  const tip=({model,result})=>result.U[model.groups.Tip[0][0]][2]
  close(tip(await results()),.1/(1+.5*(30/24)**2))
  await loc('props').getByRole('combobox',{name:'Brick formulation'}).selectOption('Hex8I')
  await state(false)
  await click('solve');await state(true)
  close(tip(await results()),.1)
  await select('quantity','vm')
  await select('mag','0')
  await click('reset')
  await loc('ink').click()
  assert(await loc('probe').isVisible())
  assert.match(await loc('probe').innerText(),/Hex8I/)
  assert.match(await loc('probe').innerText(),/stress samples/i)
  await loc('probe').getByRole('button',{name:'Close'}).click()
  assert(await loc('probe').isHidden())

  // A changed or invalid model must not keep stale result downloads enabled.
  const caseData=JSON.parse(await download('save','json'))
  await tab('json')
  const apply=async model=>{
   await loc('source').fill(JSON.stringify(model))
   await state(false)
   await click('solve')
  }
  await apply({...caseData,supports:[]})
  await state(false)
  assert.match(await read(),/singular|unrestrained|rigid/i)
  await apply({...caseData,supports:[...caseData.supports,{group:'Root',values:[1]}]})
  await state(false)
  assert.match(await read(),/conflict/i)
  caseData.name='Double modulus'
  caseData.props.E*=2
  await apply(caseData)
  await state(true)
  close(tip(await results()),.05)
  const saved=await download('save','json')
  assert.deepEqual(JSON.parse(saved),caseData)
  await newExample('Frame2')
  await open('edited.json',saved,caseData.name)
  await state(true)
  close(tip(await results()),.05)
  console.log('Elements: formulation change, probe, failure handling and case JSON passed')

  // Import only geometry. Assign the restraint and load through Conditions.
  await open('arch.msh',demoMSH,'arch.msh')
  await state(false)
  await tab('bc')
  const add=bc.getByRole('button',{name:'+ Add',exact:true})
  await add.first().click()
  await menu('Region').selectOption('Root')
  await add.nth(1).click()
  await menu('Region',1).selectOption('Tip')
  await menu('Distribution').selectOption('force')
  const loadX=()=>bc.getByRole('spinbutton',{name:'X',exact:true}).last()
  await edit(loadX(),1000)
  await click('solve');await state(true)
  const a=await results()
  assert.equal(a.model.elements.length,48)
  assert.equal(a.model.supports[0].group,'Root')
  assert.equal(a.model.loads[0].group,'Tip')
  const sumX=t=>t.reduce((s,v)=>s+v[0],0)
  close(sumX(a.result.f),1000);close(sumX(a.result.R),-1000)
  // Convert to unit traction with a uniform multiplier of two. The arch
  // has a 36 mm by 20 mm end patch, so its resultant must be 1440 N.
  await menu('Distribution').selectOption('traction')
  await edit(loadX(),1)
  await menu('Multiplier').selectOption('1')
  await edit(bc.getByRole('spinbutton',{name:'A',exact:true}),2)
  await state(false)
  await click('solve');await state(true)
  const b=await results()
  close(sumX(b.result.f),1440);close(sumX(b.result.R),-1440)
  assert.deepEqual(b.model.loads[0].linear,[2,0,0,0])
  const gmsh=await download('meshOut','msh')
  assert.match(gmsh,/\$MeshFormat\s+2\.2 0 8/)
  assert.match(gmsh,/\$Elements\s+48\s/)
  for(const field of ['displacement_mm','reaction_N','vm_peak_sample_MPa','energy_N_mm'])
   assert(gmsh.includes('"'+field+'"'),field)
  assert.deepEqual(errors,[])
  console.log('Elements: Gmsh import, assignments, resultant balance and export passed')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
