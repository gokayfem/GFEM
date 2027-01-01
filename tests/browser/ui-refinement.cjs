'use strict'
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {text}=require('node:stream/consumers')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {refine}=require('../../src/mesh/stress-refine')
const P=require('../../src/project/project')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:800,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  const pj=id=>page.locator('#pj'+id)
  const click=id=>pj(id).click()
  const apply=pj('RefineApply'),fraction=pj('RefineFraction'),report=pj('RefineReport')
  const download=async id=>{
   const [file]=await Promise.all([page.waitForEvent('download'),click(id)])
   return JSON.parse(await text(await file.createReadStream()))
  }
  const computed=async preconditioner=>{
   await pj('cancel').waitFor({state:'hidden'})
   await pj('status').filter({hasText:/^Computed|Study failed/}).waitFor()
   assert.match(await pj('status').innerText(),/^Computed/)
   const data=await download('export'),s=data.result.summary
   const count=preconditioner==='Multigrid'?'Levels':'Subdomains'
   assert.equal(s.Solver,'pcg')
   assert.equal(s.Preconditioner,preconditioner)
   assert(s[count]>1&&s['PCG iterations']>0)
   assert(s['Relative residual']>=0&&s['Relative residual']<1e-8)
   const panel=await pj('panel').innerText()
   for(const key of ['Preconditioner','PCG iterations',count])assert(panel.includes(key+'\n'+s[key]),panel)
   assert.match(panel,/Relative residual\s+[\d.e+-]+/)
   assert.deepEqual(errors,[])
   return data
  }
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href+'#adaptive')
  const initial=await computed('Multigrid')
  await click('RefinePreview')
  assert(await apply.isEnabled())
  const stale=await apply.elementHandle()
  await click('details')
  assert.equal(await pj('solver').inputValue(),'pcg-mg')
  await pj('solver').selectOption('pcg-schwarz')
  // Even a queued click from the old result must not replace the edited project.
  await stale.evaluate(button=>button.click())
  assert.match(await pj('status').innerText(),/Study changed/)
  await click('results')
  assert.equal(await apply.count(),0)
  await click('run')
  const source=await computed('Schwarz')
  assert.equal(source.study,initial.study)
  const original=P.resolve(source.project,source.study)
  assert.deepEqual(original.model,{...P.resolve(initial.project,initial.study).model,solver:'pcg-schwarz'})
  assert(await apply.isDisabled())
  await pj('RefineMetric').selectOption('stress')
  await click('RefinePreview')
  assert(await apply.isEnabled())
  await pj('RefineMetric').selectOption('jump')
  assert(await apply.isDisabled())
  assert.equal(await report.innerText(),'')
  await click('RefinePreview')
  for(const invalid of ['0','1.1','']){
   await fraction.fill(invalid)
   assert(await apply.isDisabled())
   await click('RefinePreview')
   assert.match(await report.innerText(),/fraction above 0 and at most 1/i)
   assert(await apply.isDisabled())
  }
  await fraction.fill('0.2')
  await click('RefinePreview')
  const expected=refine(original.model,source.result)
  const {marked,affected,splitEdges,model}=expected
  assert((await report.innerText()).includes(marked+' marked · '+affected+' affected · '+splitEdges+' split edges'))
  for(const k of ['nodes','elements']){
   assert(model[k].length>original.model[k].length)
   assert((await report.innerText()).includes(original.model[k].length+' → '+model[k].length))
  }
  assert(await pj('panel').evaluate(e=>e.scrollWidth<=e.clientWidth&&document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(await download('save'),source.project)
  await apply.click()
  assert.match(await pj('status').innerText(),/Created a refined copy/)
  assert.equal(await pj('solver').inputValue(),'pcg-schwarz')
  await click('run')
  const copy=await computed('Schwarz')
  assert.notEqual(copy.study,source.study)
  assert.equal(copy.project.studies.length,2)
  assert.equal(copy.project.parts.length,2)
  assert.deepEqual(P.resolve(copy.project,source.study),original)
  const refined=P.resolve(copy.project,copy.study)
  assert.notEqual(refined.part.id,original.part.id)
  assert.deepEqual(refined.model,{...model,name:refined.model.name})
  assert.equal(copy.result.summary.Elements,model.elements.length)
  if(process.env.GFEM_ADAPT_DIR){
   await page.setViewportSize({width:1780,height:1250})
   for(let i=0;i<4;i++)await pj('height').press('ArrowUp')
   await pj('field').selectOption('vm')
   await pj('wire').check()
   await click('fit')
   await click('RefinePreview')
   await pj('panel').evaluate(e=>e.scrollTop=0)
   await page.mouse.move(0,0)
   await page.screenshot({path:join(process.env.GFEM_ADAPT_DIR,'GFEM-0.18-adaptive.png')})
  }
  await pj('tasks').locator('[data-study="'+source.study+'"]').click()
  assert.deepEqual((await download('export')).result,source.result)
  // Uniformly split the fixture three times, then solve the larger mesh.
  let large=original.model
  for(let i=0;i<3;i++)large=refine(large,{U:large.nodes,results:large.elements.map(()=>({peak:1}))},{metric:'stress',fraction:1}).model
  assert.equal(large.elements.length,1536)
  const project=P.empty('Large preview')
  P.addModel(project,large)
  await pj('file').setInputFiles({name:'large.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))})
  await page.waitForFunction(()=>document.getElementById('pjname').value==='Large preview')
  await click('run')
  const solved=await computed('Schwarz')
  // Dispatch in one turn so even a fast worker cannot win the race.
  for(const cancel of [true,false]){
   assert(await pj('RefinePreview').evaluate((button,cancel)=>{
    button.click()
    const stop=document.getElementById('pjcancel'),metric=document.getElementById('pjRefineMetric')
    const busy=button.disabled&&!stop.hidden&&document.getElementById('pjRefineApply').disabled
    if(cancel)stop.click()
    else{metric.value='stress';metric.dispatchEvent(new Event('change'))}
    return busy&&!button.disabled&&stop.hidden
   },cancel))
   assert(await apply.isDisabled())
   assert.equal(await report.innerText(),'')
  }
  await fraction.fill('0')
  await click('RefinePreview')
  await report.filter({hasText:/fraction above 0 and at most 1/i}).waitFor()
  assert(await apply.isDisabled())
  await fraction.fill('0.2')
  const started=page.waitForEvent('worker')
  await click('RefinePreview')
  await started
  await report.filter({hasText:/split edges/}).waitFor()
  const expectedLarge=refine(large,solved.result,{metric:'stress'}).model
  await apply.click()
  const saved=await download('save')
  assert.deepEqual(saved.parts[0],project.parts[0])
  assert.deepEqual(saved.parts[1].model,{...expectedLarge,name:saved.parts[1].name})
  assert.deepEqual(errors,[])
  console.log('Adaptive Tet4 passed Multigrid, Schwarz, invalid and stale previews, narrow controls, refined copy, preserved source result and cancellable 1,536-cell worker preview.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
