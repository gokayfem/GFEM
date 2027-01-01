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
  await add('mapped')
  const initial=await read()
  const data=q('dialog').locator('textarea')
  await click('EditPressure0')
  await data.fill('16,')
  await error(/Line 1/)
  await data.fill('16,2\n16,3')
  await error(/duplicate node/i)
  await data.fill('16,2')
  await error(/missing node/i)
  await data.fill('Node ID,MPa\n16,-2\n17,1e-1\n18,3\n19,4')
  await apply()
  const edited=await read()
  assert.deepEqual(edited.pressureMaps,[{group:'Tip',values:[[16,-2],[17,.1],[18,3],[19,4]]}])
  await click('run')
  await q('status').filter({hasText:/Computed/}).waitFor()
  await q('tabs').locator('button').first().click()
  await click('AddPressure')
  assert.equal(await data.inputValue(),'Node ID\tMPa\n0\t0\n3\t0\n4\t0\n7\t0')
  const group=q('dialog').getByLabel('Surface group')
  await group.selectOption('Tip')
  await click('PressureTemplate')
  await error(/duplicate face/i)
  await group.selectOption('Root')
  await click('PressureTemplate')
  await apply()
  assert.equal((await read()).pressureMaps.length,2)
  await click('RemovePressure1')
  assert.deepEqual(await read(),edited)
  await click('RemovePressure0')
  assert.equal((await read()).pressureMaps,undefined)
  await click('undo')
  assert.deepEqual(await read(),edited)
  assert.notDeepEqual(initial,edited)
  assert.deepEqual(failures,[])
  console.log('Pressure template, CSV, node and face validation, solve, removal and undo passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
