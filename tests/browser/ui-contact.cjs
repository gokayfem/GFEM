'use strict'
const openModel=require('./open-model.cjs')
// Run after build-web.js. Optional argv[2] selects a packaged HTML file.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {buffer}=require('node:stream/consumers')
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
  page.setDefaultTimeout(12000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  // Observe the actual handoff to the renderer without changing the model or result.
  await page.addInitScript(()=>{
   Object.defineProperty(window,'makeHistoryView',{configurable:true,set(factory){
    Object.defineProperty(window,'makeHistoryView',{value:(...args)=>{
     const view=factory(...args),display=view.display
     view.display=result=>{
      const shown=display(result)
      window.shownPressure=shown?.frameContact?.faceMean?.map(q=>q.value)??null
      return shown
     }
     return view
    }})
   }})
  })
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const el=k=>page.locator('#el'+k)
  const tab=k=>page.locator('#elsettings [data-model='+k+']').click()
  const source=async()=>JSON.parse(await el('source').inputValue())
  const results=async()=>{
   const [f]=await Promise.all([page.waitForEvent('download'),el('results').click()])
   return JSON.parse(await buffer(await f.createReadStream())).result
  }
  const solved=async()=>{
   await el('cancel').waitFor({state:'hidden',timeout:90000})
   assert.match(await el('status').innerText(),/^Solved/)
   assert(await el('results').isEnabled())
   assert.deepEqual(errors,[])
  }
  const solve=async()=>{await el('solve').click();await solved()}
  const control=(name,role='spinbutton')=>el('props').getByRole(role,{name,exact:true})
  const edit=async(a,v)=>{await a.fill(String(v));await a.press('Tab')}
  const history=el('history'),slider=history.getByRole('slider')
  const response=history.getByRole('combobox',{name:'History response'})
  const quantity=el('quantity')
  await page.locator('#pages [data-page=elements]').click()
  await solved()
  for(const name of ['Slider','Hard','HardFine','HardDense','Hertz','Pulses']){
   await openModel(page,name,'elements')
   await solved()
   const r=await results(),frames=(r.steps||r.transient).frames
   assert(frames.length>=1&&frames.every(f=>Number.isFinite(f.residual)),name)
   if(frames.length>1)await slider.press('Home')
   else assert(name==='Hertz'&&await slider.isDisabled())
   if(name==='Pulses'){
    assert(await quantity.isDisabled())
    assert.equal(frames.length,161)
    await response.selectOption('supportY')
    assert.match(await history.innerText(),/support Y.* N/)
    await el('props').locator('summary').click()
    const path=control('Load 1 · nodal','textbox')
    const before=(await source()).transient.loadFactors
    await edit(path,'')
    assert.deepEqual((await source()).transient.loadFactors,[null,before[1]])
    await edit(path,before[0].join(','))
    await tab('bc')
    const loads=el('bc').locator('.elist').filter({hasText:'Loads'})
    await loads.getByText('+ Add',{exact:true}).click()
    assert.deepEqual((await source()).transient.loadFactors,[...before,null])
    await loads.getByText('Remove',{exact:true}).click()
    assert.deepEqual((await source()).transient.loadFactors,before)
    await tab('props')
    await solve()
    assert.deepEqual((await results()).U,r.U)
   }else{
    assert.equal(r.steps.method,'hard')
    assert(await quantity.isEnabled())
    await quantity.selectOption('meanP')
    if(frames.length>1){
     assert(await quantity.locator('[value=vm]').isDisabled())
     assert.deepEqual(await page.evaluate(()=>window.shownPressure),frames[0].contact.faceMean.map(q=>q.value))
     await slider.press('End')
    }
    assert.equal(await page.evaluate(()=>window.shownPressure),null)
    assert.equal(await quantity.inputValue(),'meanP')
    if(frames.length>1){
     await slider.press('ArrowLeft')
     assert.deepEqual(await page.evaluate(()=>window.shownPressure),frames.at(-2).contact.faceMean.map(q=>q.value))
    }
    await quantity.selectOption('u')
    await response.selectOption('forceZ')
    assert.match(await history.innerText(),/Obstacle Z.* N/)
    assert(frames.some(f=>f.contact.faceMean.some(q=>q.value>0)))
    if(name==='Slider'){
     assert.doesNotMatch(await history.innerText(),/Load ×/)
     await response.selectOption('work')
     assert.match(await history.innerText(),/Friction work.*N·mm/)
     await response.selectOption('shearX')
     assert.match(await history.innerText(),/Shear X.* N/)
     await el('props').locator('summary').click()
     await edit(control('Friction · 0–2'),.2)
     await edit(control('Load 1 · Platen','textbox'),'0, .2, .6, 1, .8, .5, 0, -.6, -.9')
     assert.equal((await source()).steps.loadFactors[0].at(-1),-.9)
     await solve()
     const contact=(await results()).steps.frames.at(-1).contact
     assert(Math.abs(Math.hypot(...contact.friction)-200)<1e-5)
    }
    if(name==='Hard'){
     await el('props').locator('summary').click()
     const method=control('Method','combobox')
     assert(await control('Analysis','combobox').isDisabled())
     await edit(control('Gap tolerance · mm'),2e-8)
     const bore=control('Bore radius · mm').first()
     await edit(bore,'')
     assert.equal((await source()).obstacles[0].boreRadius,undefined)
     await edit(bore,12)
     await method.selectOption('penalty')
     assert.equal((await source()).contact,undefined)
     await edit(control('Penalty · N/mm³').first(),18000)
     await method.selectOption('hard')
     assert.equal((await source()).contact.tolerance,2e-8)
     assert.equal((await source()).obstacles[0].penalty,18000)
     await solve()
    }
   }
   console.log(name+' passed '+frames.length+' frames')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
