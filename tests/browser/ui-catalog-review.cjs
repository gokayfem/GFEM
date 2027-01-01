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
  page.setDefaultTimeout(15000)
  page.on('pageerror',err=>errors.push(err.stack))
  page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  const el=id=>page.locator('#'+id),click=id=>el(id).click(),read=id=>el(id).innerText()
  const download=async id=>{
   const [file]=await Promise.all([page.waitForEvent('download'),click(id)])
   return JSON.parse(await text(await file.createReadStream()))
  }
  const pick=name=>page.locator('#mcRows tr').getByText(name,{exact:true}).first().click()
  async function open(origin,query,name){
   await page.locator('[data-catalog="active"]').click()
   await el('materialCatalog').waitFor()
   await el('mcOrigin').selectOption(origin)
   await el('mcFind').fill(query)
   await pick(name)
  }
  const closed=()=>el('materialCatalog').waitFor({state:'hidden'})
  const nichrome='Nichrome (heating circuit)'

  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.locator('#ribbon [data-tab=mat]').click()
  const original=await el('E').inputValue()

  // Withheld ratio and carried credit.
  await open('FreeCAD','Copper-230','Copper-230')
  assert(await el('mcApply').isDisabled())
  assert.match(await read('mcDetail'),/withheld[\s\S]*Copper Development Association/)
  await click('mcClose')

  // A provisional record needs confirmation. Every exit leaves the model alone.
  await open('COMSOL examples','provisional',nichrome)
  assert.match(await read('mcRows'),/provisional/)
  assert.match(await read('mcCaution'),/20 J/)
  assert.match(await read('mcCredit'),/COMSOL · No license recorded/)
  assert(await el('mcReview').isHidden())
  await click('mcApply')
  assert.match(await read('mcReview'),/Nichrome[\s\S]*20 J/)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'mcReviewBack')
  if(process.env.GFEM_PREVIEW_DIR)await page.screenshot({path:join(process.env.GFEM_PREVIEW_DIR,'catalog-review.png')})
  await click('mcReviewBack')
  assert(await el('mcReview').isHidden())
  await click('mcApply')
  await page.keyboard.press('Escape')
  assert(await el('mcReview').isHidden()&&await el('materialCatalog').isVisible())
  await click('mcApply')
  await pick('Glass (solar panel model)')
  assert(await el('mcReview').isHidden())
  await el('mcReviewApply').evaluate(b=>b.click())
  assert(await el('materialCatalog').isVisible())
  await pick(nichrome)
  await click('mcApply')
  await el('mcTarget').selectOption('')
  assert(await el('mcReview').isHidden())
  await click('mcClose')
  assert.equal(await el('E').inputValue(),original)

  await open('COMSOL examples','Nichrome',nichrome)
  await click('mcApply')
  await click('mcReviewApply')
  await closed()
  assert.equal(await el('E').inputValue(),'213')
  const saved=(await download('save')).catalog
  assert.equal(saved.author,'COMSOL')
  assert.match(saved.license,/No license recorded/)
  assert.equal(saved.status,'provisional')

  // An ordinary record applies in one step and keeps its attribution.
  await open('FreeCAD','6061-T6','Aluminum 6061-T6')
  assert(await el('mcCaution').isHidden())
  await click('mcApply')
  await closed()
  const plain=(await download('save')).catalog
  assert.deepEqual([plain.author,plain.license,plain.status],['FreeCAD','CC-BY-4.0',undefined])

  // Personal imports keep attribution and tolerate unrelated legacy fields.
  await open('FreeCAD','6061-T6','Aluminum 6061-T6')
  await page.click('#mcLocal summary')
  await click('mcNotices')
  const notices=await el('mcCredits').locator('pre').textContent()
  for(const s of ['Kanji Ono','creativecommons.org/licenses/by/4.0','2027-01-02','GFEM notices index'])assert(notices.includes(s),s)
  await page.keyboard.press('Escape')
  const card={name:'Imported alloy',source:'Lab',props:{E:50000,rho:2e-9,nu:.25}}
  await el('mcFile').setInputFiles({name:'cards.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([
   {...card,author:'Lab team',license:'CC0 1.0',status:'provisional',caution:'Single specimen.'},
   {...card,name:'Legacy alloy',status:'ok',license:null}]))})
  await page.waitForFunction(()=>document.querySelector('#mcInfo').textContent.includes('2 personal'))
  await pick('Imported alloy')
  assert.equal(await read('mcCredit'),'Lab team · CC0 1.0')
  await click('mcApply')
  await click('mcReviewApply')
  await closed()
  assert.equal((await download('save')).catalog.author,'Lab team')

  await page.locator('#pages [data-page=elements]').click()
  await openModel(page,'Hex8','elements')
  await open('Articles · directional','spruce','Resonant spruce (acoustic grade A)')
  await click('mcApply')
  await click('mcReviewApply')
  await closed()
  const props=JSON.parse(await el('elsource').inputValue()).props
  assert.equal(props.catalog.license,'CC BY 4.0')
  assert.match(props.catalog.author,/Dinuli/)
  await click('elsolve')
  await page.waitForFunction(()=>/^Solved/i.test(document.querySelector('#elstatus').textContent))

  await page.locator('#pages [data-page=fluids]').click()
  await page.waitForFunction(()=>document.querySelector('#flStatus').textContent==='Ready')
  await open('CoolProp','Water','Water · 20 °C')
  await click('mcApply')
  await closed()
  await page.waitForFunction(()=>document.querySelector('#flStatus').textContent==='Ready')
  assert.match((await download('flSave')).catalog.license,/CoolProp/)
  assert.deepEqual(errors,[])
  console.log('Provisional confirmation and saved material attribution passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
