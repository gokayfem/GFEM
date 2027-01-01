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
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.on('dialog',d=>{errors.push(d.message());return d.dismiss()})
  page.setDefaultTimeout(12000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const q=id=>page.locator('#pj'+id),click=id=>q(id).click()
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('gfem-project-v1')))
  const preview=async()=>{
   await click('replace')
   assert(await q('boreRadius').isDisabled())
   await q('meshGeometryEdit').check()
   assert(await q('boreWidth').isDisabled())
   await q('boreRadius').fill('12')
   await q('boreRadial').fill('3')
   await click('confirm')
  }
  await page.locator('[data-page=project]').click()
  await click('new')
  await openModel(page,'bore','project')
  const original=await saved(),part=original.parts[0]
  assert.equal(part.geometry.radius,10)
  await preview()
  const report=await q('DialogBody').innerText()
  assert.match(report,/Bore diameter 20 → 24 mm/)
  assert.match(report,/Bore \(force\).*375\.9682 → 451\.1618 mm²/)
  assert.match(report,/Xmin \(support\)/)
  assert.match(report,/\[1000, 0, 0\] → \[1000, 0, 0\] N/)
  assert(await q('dialog').locator('canvas').isVisible())
  assert.deepEqual(await saved(),original)
  await q('dialog').getByRole('button',{name:'Apply geometry change'}).click()
  const edited=await saved(),next=edited.parts[0]
  assert.deepEqual(next.geometry,{...part.geometry,radius:12,radial:3})
  assert.deepEqual(next.model.loads,part.model.loads)
  assert.deepEqual(next.model.supports,part.model.supports)
  assert.equal(next.model.elements.length,192)
  await click('run')
  await q('cancel').waitFor({state:'hidden',timeout:45000})
  assert.match(await q('status').innerText(),/^Computed/)
  const [file]=await Promise.all([page.waitForEvent('download'),click('export')])
  const {project,result}=JSON.parse(await text(await file.createReadStream()))
  assert.deepEqual(project,edited)
  assert.equal(result.U.length,next.model.nodes.length)
  const {applied,support,sum}=result.balance
  for(const [i,value] of [1000,0,0,0,3000,0].entries()){
   assert(Math.abs(applied[i]-value)<1e-6)
   assert(Math.abs(support[i]+value)<1e-6)
   assert(Math.abs(sum[i])<1e-6)
  }
  await click('undo')
  assert.deepEqual(await saved(),original)
  part.model.groups.Bore.pop()
  original.name='Incomplete bore'
  await q('file').setInputFiles({name:'partial.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))})
  await page.waitForFunction(()=>document.querySelector('#pjname').value==='Incomplete bore')
  const partial=await saved()
  await preview()
  assert.match(await q('DialogError').innerText(),/Partial generated boundary Bore/)
  assert.deepEqual(await saved(),partial)
  assert.deepEqual(errors,[])
  console.log('Loaded bore preview, approval, solved force and moment balance, undo and partial boundary rejection passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
