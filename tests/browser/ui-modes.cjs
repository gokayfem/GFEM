'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {text}=require('node:stream/consumers')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack)})
  page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const el=k=>page.locator('#el'+k)
  const source=async()=>JSON.parse(await el('source').inputValue())
  const solved=async()=>{
   await el('cancel').waitFor({state:'hidden'})
   assert.match(await el('status').innerText(),/^Solved/)
   assert(await el('results').isEnabled())
   assert.doesNotMatch(await el('data').innerText(),/NaN|Infinity/)
   assert.deepEqual(errors,[])
  }
  const choose=async key=>{await openModel(page,key,'elements');await solved()}
  const solve=async()=>{await el('solve').click();await solved()}
  const download=async key=>{
   const [file]=await Promise.all([page.waitForEvent('download'),el(key).click()])
   return text(await file.createReadStream())
  }
  const bar=el('modebar'),phase=bar.getByRole('slider'),pick=bar.getByRole('combobox')
  const rows=el('data').locator('button.efreq')
  const analysis=el('props').getByRole('combobox',{name:'Analysis',exact:true})
  const count=el('props').getByRole('spinbutton',{name:'Modes to return'})
  const advanced=async()=>{if(!await analysis.isVisible())await el('props').locator('summary').first().click()}
  await page.locator('#pages [data-page=elements]').click()
  await solved()
  await choose('Modes')
  assert.equal(await rows.count(),6)
  assert(await el('quantity').isHidden())
  await advanced()
  await count.fill('3')
  await count.press('Tab')
  assert(await el('results').isDisabled())
  assert(await bar.isHidden())
  await solve()
  assert.equal(await rows.count(),3)
  await rows.nth(2).click()
  assert.equal(await pick.inputValue(),'2')
  await pick.selectOption('1')
  assert.equal(await rows.nth(1).getAttribute('aria-pressed'),'true')
  await bar.getByText('Animate',{exact:true}).click()
  await page.waitForFunction(()=>Number(document.querySelector('#elmodebar input').value)>10)
  await bar.getByText('Pause',{exact:true}).click()
  await phase.press('End')
  assert.equal(await phase.inputValue(),'360')
  const frame=await el('view').screenshot()
  await phase.press('Home')
  for(let i=0;i<5;i++)await phase.press('PageUp')
  assert(!frame.equals(await el('view').screenshot()),'phase must change the displayed shape')
  const {model,result}=JSON.parse(await download('results'))
  assert.equal(model.modal.count,3)
  assert.equal(result.modal.modes.length,3)
  assert(result.residual<1e-7)
  const msh=await download('meshOut')
  assert.equal(msh.split('$NodeData').length,4)
  for(const [i,{frequency,U}] of result.modal.modes.entries()){
   assert.equal(U.length,model.nodes.length)
   assert(msh.includes('mode_'+(i+1)+'_'+frequency.toPrecision(6)+'_Hz_unit_modal_mass_translation'))
  }
  await choose('Hex8')
  const initial=await source()
  assert(initial.loads.length>0)
  await advanced()
  for(const key of ['static','transient']){
   if(key==='transient')await analysis.selectOption(key)
   const previous=await source()
   await analysis.selectOption('modal')
   assert.deepEqual((await source()).loads,[])
   assert(!(await source()).transient)
   await solve()
   assert(await bar.isVisible())
   await analysis.selectOption(key)
   assert(await bar.isHidden())
   assert(await el('quantity').isVisible())
   const restored=await source()
   assert.deepEqual(restored.loads,initial.loads)
   assert.deepEqual(restored.transient,previous.transient)
   assert(!restored.modal)
   await solve()
  }
  assert.deepEqual(errors,[])
  console.log('Modal preset, count, row and menu selection, animation, JSON, Gmsh and load restoration passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
