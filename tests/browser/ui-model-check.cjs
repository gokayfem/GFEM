'use strict'
const openModel=require('./open-model.cjs')
// Run against the generated bundle. Optional first argument points to an alternate build.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {text}=require('node:stream/consumers')
const {inspect}=require('../../src/mechanics/elements')
const example=require('../../src/models/element-examples')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({acceptDownloads:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.locator('#pages [data-page=elements]').click()
  await openModel(page,'Hex8','elements')
  await page.locator('#elsettings [data-model=json]').click()
  const source=page.locator('#elsource')
  const model=JSON.parse(await source.inputValue())
  const dlg=page.getByRole('dialog',{name:'Model check'})
  const open=()=>page.click('#elcheck')
  const save=dlg.getByRole('button',{name:'Export report JSON'})
  const close=async()=>{
   await page.keyboard.press('Escape')
   await dlg.waitFor({state:'detached'})
  }
  const status=await page.locator('#elstatus').innerText()
  await open()
  await save.waitFor()
  const [download]=await Promise.all([page.waitForEvent('download'),save.click()])
  const report=JSON.parse(await text(await download.createReadStream()))
  assert.deepEqual(report,JSON.parse(JSON.stringify(inspect(model))))
  assert.match(await dlg.innerText(),/Min\. scaled Jacobian/)
  assert.equal(report.bodies[0].rigidDeficit,0)
  await close()
  assert.equal(await page.locator('#elstatus').innerText(),status)
  const individual=async m=>{
   const expected=inspect(m).loads
   await source.fill(JSON.stringify(m))
   await open()
   await save.waitFor()
   const summary=dlg.locator('summary',{hasText:'Individual loads'})
   assert.equal(await summary.locator('..').getAttribute('open'),null)
   await summary.press('Enter')
   const table=dlg.getByRole('table',{name:'Individual loads at input amplitude'})
   await table.waitFor()
   const rows=table.locator('tbody tr')
   const format=x=>String(Number(x.toPrecision(6)))
   assert.equal(await rows.count(),expected.length)
   for(const [i,q] of expected.entries()){
    const values=q.forceN?[q.forceN.map(format).join(', '),q.momentNmm.map(format).join(', ')]:[format(q.axialN)]
    assert.deepEqual(await rows.nth(i).locator('td').allTextContents(),
     [(i+1)+'. '+q.kind,q.region,q.area==null?'—':format(q.area),...values])
   }
   await close()
  }
  const loaded=example('Hex8')
  loaded.props.rho=7.85e-9
  loaded.gravity=[0,-9810,0]
  loaded.loads.push({kind:'force',group:'Tip',vector:[0,5,0]})
  await individual(loaded)
  await individual(example('Quad4','axisym'))

  // Cancel synchronously before a message can be delivered, then replace a second pending job.
  await page.evaluate(m=>{
   const terminate=Worker.prototype.terminate
   let stopped=0,reads=0
   Worker.prototype.terminate=function(){stopped++;return terminate.call(this)}
   try{
    const start=()=>checkElements(()=>{reads++;return m})
    start()
    document.querySelector('#modelCheck button').click()
    start()
    checkElements(()=>({...m,name:'Latest model'}),i=>{window.focusedElement=i})
    if(stopped!==2||reads!==2)throw Error('Worker lifecycle or model getter count')
   }finally{Worker.prototype.terminate=terminate}
  },model)
  await save.waitFor()
  assert.equal(await dlg.locator('h3').first().innerText(),'Latest model')
  await dlg.getByRole('button',{name:/View minimum/}).click()
  assert.equal(await page.evaluate(()=>window.focusedElement),report.quality.element-1)
  assert.equal(await dlg.count(),0)

  await source.fill('{')
  await open()
  await dlg.getByText('Check failed').waitFor()
  assert((await dlg.locator('.ck-body').innerText()).length>0)
  await close()
  await source.fill('{}')
  await open()
  await dlg.getByText('Check failed').waitFor()
  await close()
  const edited=JSON.stringify({...model,name:'<b>Unsaved model</b>',supports:[]})
  await source.fill(edited)
  await open()
  await save.waitFor()
  assert.match(await dlg.innerText(),/rigid motion/i)
  assert.equal(await dlg.locator('h3').first().innerText(),'<b>Unsaved model</b>')
  await page.setViewportSize({width:375,height:680})
  assert(await dlg.evaluate(d=>d.scrollWidth<=d.clientWidth&&d.getBoundingClientRect().height<=innerHeight))
  await close()
  assert.equal(await source.inputValue(),edited)
  assert.deepEqual(errors,[])
  console.log('Model check UI passed · export parity, individual loads, gravity, axisymmetry, cancel, replacement, focus, invalid and pending JSON, narrow layout')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
