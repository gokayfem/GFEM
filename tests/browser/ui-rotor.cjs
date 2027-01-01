const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
 try{
  const page=await browser.newPage({viewport:{width:1500,height:1020}}),errors=[]
  const q=k=>page.locator('#pj'+k)
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../dist/GFEM.html'))).href+(process.argv[2]?'':'#rotor'))
  await q('status').filter({hasText:'Computed'}).waitFor({timeout:45000})
  assert.match(await q('panel').innerText(),/0.05179/)
  assert.equal(await q('wire').isChecked(),false)
  assert.equal(await q('gpu').evaluate(c=>c.getContext('webgl2').getError()),0)
  assert.equal(await page.evaluate(()=>localStorage.getItem('gfem-project-v1')),null)
  const dest=process.env.GFEM_PREVIEW_DIR
  if(dest){
   await page.screenshot({path:path.join(dest,'GFEM-0.18-view.png')})
   await q('Render').click()
   const [save]=await Promise.all([page.waitForEvent('download'),q('RenderPanel').getByText('Save PNG').click()])
   await save.saveAs(path.join(dest,'GFEM-0.18-field.png'))
   await q('RenderPanel').getByText('Close').click()
  }
  await q('wire').check()
  await q('field').selectOption('vm')
  await q('wire').uncheck()
  assert.equal(await q('gpu').evaluate(c=>c.getContext('webgl2').getError()),0)
  assert.deepEqual(errors,[])
  console.log('Auto-running rotor, independent recovery storage, nodal, per-cell and mesh displays passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
