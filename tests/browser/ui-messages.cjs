'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')

async function main(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(12000)
  const pj=id=>page.locator('#pj'+id)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.locator('[data-page=project]').click()
  assert.equal(await pj('messages').getAttribute('aria-expanded'),'false')
  await openModel(page,'mapped','project')
  await pj('run').click()
  await page.waitForFunction(()=>document.getElementById('pjstatus').textContent.includes('Computed'))
  await pj('file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{')})
  await page.waitForFunction(()=>document.getElementById('pjstatus').textContent.includes('Open failed'))
  assert.ok(await pj('log').isHidden())
  await pj('messages').click()
  assert.equal(await pj('messages').getAttribute('aria-expanded'),'true')
  const rows=pj('log').locator('tbody tr')
  const result=rows.filter({hasText:'Computed'}).first()
  assert.match(await result.locator('td').nth(0).innerText(),/^\d\d:\d\d:\d\d$/)
  assert.ok((await result.locator('td').nth(1).innerText()).trim())
  assert.equal(await result.locator('td').nth(2).innerText(),'Info')
  assert.match(await rows.last().innerText(),/Error\s+Open failed/)
  await page.keyboard.press('Escape')
  assert.ok(await pj('messages').evaluate(el=>document.activeElement===el))
  await page.keyboard.press('Enter')
  for(const [width,height] of [[1280,800],[800,600],[375,740]]){
   await page.setViewportSize({width,height})
   assert.ok(await pj('log').evaluate(el=>el.clientWidth===el.parentElement.clientWidth && el.clientHeight>=100))
   assert.ok(await pj('log').locator('.pjlogscroll').evaluate(el=>el.scrollWidth<=el.clientWidth))
  }
  await pj('log').getByRole('button',{name:'Clear'}).click()
  assert.equal(await rows.count(),0)
  assert.ok(await pj('log').getByRole('button',{name:'Clear'}).isDisabled())
  await pj('log').getByRole('button',{name:'Close messages'}).click()
  assert.ok(await pj('log').isHidden())
  assert.deepEqual(errors,[])
  console.log('Project messages passed — solve, failed open, focus, layout and clear')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
