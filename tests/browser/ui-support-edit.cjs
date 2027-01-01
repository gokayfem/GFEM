'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {text}=require('node:stream/consumers')
const P=require('../../src/project/project')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1520,height:980},acceptDownloads:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.click('#pages [data-page=project]')
  const pj=id=>page.locator('#pj'+id),click=id=>pj(id).click()
  async function open(model){
   const [picker]=await Promise.all([page.waitForEvent('filechooser'),click('open')])
   await picker.setFiles({name:'support.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))})
   await page.waitForFunction(()=>document.querySelector('#pjfile').files.length===0)
   await pj('tasks').locator('[data-item="support:0"]').waitFor({state:'attached'})
  }
  async function save(){
   const [file]=await Promise.all([page.waitForEvent('download'),click('save')])
   return JSON.parse(await text(await file.createReadStream()))
  }
  async function edit(){
   const support=page.locator('[data-item="support:0"]')
   await support.click()
   await click('editSupport')
   await pj('Support0').waitFor()
  }
  const model=P.example('structural').model
  await open(model)
  await edit()
  for(const i of [0,1,2])await pj('Support'+i).fill('')
  await click('confirm')
  assert.match(await pj('DialogError').innerText(),/at least one active component/)
  await pj('Support0').fill('0')
  await pj('Support2').fill('0.012')
  await click('confirm')
  const saved=await save()
  assert.deepEqual(saved.parts[0].model.supports[0].values,[0,null,0.012])
  await click('undo')
  await click('capture')
  await click('confirm')
  await edit()
  await pj('Support0').fill('0.25')
  await click('confirm')
  const updated=await save()
  assert.deepEqual(updated.cases[0].supports[0].values,[0.25,0,0])
  assert.deepEqual(updated.parts[0].model.supports,model.supports)
  await edit()
  await pj('Support0').fill('0.5')
  await page.keyboard.press('Escape')
  assert.deepEqual(await save(),updated)
  const duplicate={group:'Root',values:[0,null,null]}
  model.supports.push(duplicate)
  await open(model)
  await edit()
  await pj('Support0').fill('0.1')
  await click('confirm')
  assert.match(await pj('DialogError').innerText(),/conflicting prescriptions/i)
  await page.keyboard.press('Escape')
  const basis=[[0,1,0],[-1,0,0],[0,0,1]]
  model.supports[0].basis=basis
  await open(model)
  await edit()
  await pj('Support1').fill('0.1')
  await click('confirm')
  assert.match(await pj('DialogError').innerText(),/conflicts/i)
  await pj('Support1').fill('0')
  await pj('Support0').fill('0.2')
  await click('confirm')
  const local=(await save()).parts[0].model.supports[0]
  assert.deepEqual(local.basis,basis)
  assert.deepEqual(local.values,[0.2,0,0])
  await open(require('../../src/models/element-examples')('Frame2'))
  await edit()
  assert.ok(await pj('Support2').isDisabled())
  assert.match(await pj('DialogBody').innerText(),/Rotation Z · rad/)
  await pj('Support5').fill('0.003')
  await click('confirm')
  assert.deepEqual((await save()).parts[0].model.supports[0].values,[0,0,null,null,null,0.003])
  assert.deepEqual(errors,[])
  console.log('Support editing passed · free/fixed, undo, shared cases, cancel, conflicts and local axes')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
