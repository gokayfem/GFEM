'use strict'
const openModel=require('./open-model.cjs')
// Build GFEM.html first. PLAYWRIGHT_MODULE can point to playwright-core.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const assert=require('node:assert/strict')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const failures=[]
  page.on('pageerror',e=>failures.push(e.message))
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.click('#pages [data-page=project]')
  const q=id=>page.locator('#pj'+id),click=id=>q(id).click()
  const add=async kind=>{await openModel(page,kind,'project')}
  const apply=async()=>{await click('confirm');await q('dialog').waitFor({state:'detached'})}
  const error=async pattern=>{await click('confirm');await q('DialogError').filter({hasText:pattern}).waitFor()}
  const read=async()=>{
   await click('options')
   const options=JSON.parse(await q('dialog').locator('textarea').inputValue())
   await page.keyboard.press('Escape')
   await q('dialog').waitFor({state:'detached'})
   return options
  }
  const P=require('../../src/project/project'),p=P.empty('Actuator'),example=P.example('cyclic')
  example.model.groups.end=[[16,17,19,18]]
  P.addModel(p,example.model,'cyclic',example.options)
  await q('file').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))})
  const field=name=>q('dialog').getByLabel(name)
  const nodes=field('Node IDs'),targets=field('Displacement · mm')
  await click('Actuator')
  await nodes.fill('16,16')
  await error(/Duplicate/)
  await nodes.fill('0')
  await error(/fixed/)
  await nodes.fill('15-20')
  await error(/range/)
  await field('Copy nodes').selectOption('0')
  assert.equal(await nodes.inputValue(),'16, 17, 19, 18')
  await click('AddTarget')
  await error(/numeric targets/)
  await targets.last().fill('-.1')
  await field('Increments per target').fill('201')
  await error(/1000 total/)
  await field('Increments per target').fill('8')
  await apply()
  assert.deepEqual(await read(),{axis:0,nodes:[16,17,19,18],increments:8,turns:[.24,-.24,.24,0,-.1]})
  await click('undo')
  assert.deepEqual(await read(),example.options)
  await add('solidPath')
  await click('Actuator')
  assert.ok(await field('Global axis').isDisabled())
  await nodes.fill('32-35')
  await field('Downward travel').fill('-2')
  await error(/positive/)
  await field('Downward travel').fill('5')
  await field('Increments').fill('10')
  await apply()
  assert.deepEqual(await read(),{nodes:[32,33,34,35],travel:5,steps:10})
  await click('run')
  await q('status').filter({hasText:/Computed/}).waitFor()
  assert.deepEqual(failures,[])
  console.log('Actuator group, node, target, validation, undo and solid solve checks passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
