'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')

async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1440,height:900}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  const geo=name=>page.locator('#geo'+name)
  const inspect=()=>page.evaluate(()=>GFEMGeometryStudio.inspect())
  await page.goto(pathToFileURL(join(__dirname,'../../dist/GFEM.html')).href)
  await page.locator('#pages [data-page=geometry]').click()
  await openModel(page,'studio')
  const original=await inspect()
  assert.equal(original.recipe.objects[0].name,'Amber breast')
  const position=original.recipe.objects[0].position.slice()
  position[0]+=5
  const stage=version=>page.evaluate(({version,position})=>GFEMGeometryStudio.stage({
   kind:'patch',updates:[{index:0,position}]
  },version),{version,position})
  assert.equal((await stage(original.version)).status,'pending')
  const preview=await inspect()
  assert(preview.pending)
  assert.deepEqual(preview.recipe.objects[0].position,position)
  assert(await geo('Review').isVisible())
  assert(await geo('Undo').isDisabled())
  const views=await page.evaluate(()=>GFEMGeometryStudio.captureViews())
  assert.equal(views.length,4)
  for(const view of views)assert.match(view,/^data:image\/jpeg;base64,\/9j\//)
  assert.equal(new Set(views).size,4)
  await geo('Discard').click()
  const restored=await inspect()
  assert(!restored.pending)
  assert.deepEqual(restored.recipe,original.recipe)
  await assert.rejects(stage(original.version),/fresh request/)
  assert.deepEqual(await inspect(),restored)
  await stage(restored.version)
  await geo('Apply').click()
  const applied=await inspect()
  assert(!applied.pending)
  assert.deepEqual(applied.recipe,preview.recipe)
  await geo('Undo').click()
  assert.deepEqual((await inspect()).recipe,original.recipe)
  assert.deepEqual(errors,[])
  console.log('Checked kingfisher preview, four JPEG views, discard, stale rejection, apply and undo')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
