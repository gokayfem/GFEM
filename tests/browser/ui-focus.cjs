'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const active=()=>page.evaluate(()=>{const e=document.activeElement;return e.id||e.dataset.key||e.dataset.item||e.tagName})
  const press=k=>page.keyboard.press(k)

  await page.focus('#tree [data-key=mat]')
  await press('Enter')
  assert.equal(await active(),'mat')
  await page.focus('#E');await page.fill('#E','100');await press('Tab')
  assert.equal(await active(),'nu')
  await page.focus('#split');await press('Space')
  assert.equal(await active(),'split')

  await page.focus('#tree [data-key=bc]')
  await press('Enter')
  assert.equal(await active(),'bc')
  await page.focus('#bc')
  await page.selectOption('#bc','bushing')
  assert.equal(await active(),'bc')
  await page.selectOption('#bc','free')
  await page.focus('#repair');await press('Enter')
  assert(await page.evaluate(()=>document.getElementById('editor').contains(document.activeElement)))

  await page.click('#pages [data-page=project]')
  const name=page.locator('#pjpanel input').first()
  await name.focus();await page.keyboard.type('x');await press('Tab')
  assert.equal(await active(),'pjloadcase')
  await name.focus();await page.keyboard.type('y');await press('Shift+Tab')
  assert.equal(await active(),'pjresults')
  await name.focus();await page.keyboard.type('z');await press('Enter')
  assert(await name.evaluate(e=>e===document.activeElement))
  const step=page.locator('#pjpanel').getByLabel('Time step · s',{exact:true})
  const following=await step.evaluate(e=>{const all=[...document.querySelectorAll('#pjpanel input,#pjpanel select,#pjpanel button')];return all.indexOf(e)+1})
  await step.fill('2');await press('Tab')
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('#pjpanel input,#pjpanel select,#pjpanel button')].indexOf(document.activeElement)),following)
  // Clicking elsewhere must not pull focus back into the panel.
  await name.focus();await page.keyboard.type('w');await page.click('#pjname')
  assert.equal(await active(),'pjname')
  await page.focus('#pjduplicate');await press('Enter')
  assert.equal(await active(),'pjduplicate')

  const studies=()=>page.evaluate(()=>GFEMAgentProject.read().project.studies.length)
  await page.evaluate(()=>document.activeElement.blur())
  const before=await studies()
  await press('Meta+z')
  assert.equal(await studies(),before-1)
  const [file]=await Promise.all([page.waitForEvent('download'),press('Meta+s')])
  assert.equal(file.suggestedFilename(),'gfem-project.json')
  await press('Meta+Enter')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Focus retention and Cmd shortcuts passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
