'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1550,height:940}})
  const errors=[]
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const tab=k=>page.click('#pages [data-page='+k+']')
  const esc=()=>page.keyboard.press('Escape')
  const center=async prefix=>{
   const b=await page.locator('#'+prefix+'ink').boundingBox()
   await page.mouse.click(b.x+b.width/2+52.5,b.y+b.height/2)
  }
  for(const prefix of ['el','pj']){
   const el=k=>page.locator('#'+prefix+k)
   const panel=el('PeelPanel'),read=()=>panel.locator('output').innerText()
   const open=()=>el('Peel').click()
   await tab(prefix==='el'?'elements':'project')
   if(prefix==='el'){
    await openModel(page,'Hex20','elements')
    await el('quantity').selectOption('bc')
   }
   await open()
   await panel.getByLabel('Enable peel').check()
   assert.match(await read(),/2\/4 cells · 1 internal face/)
   await esc()
   await center(prefix)
   await el('probe').waitFor()
   assert.match(await el('probe').innerText(),/Element 3/)
   assert.equal(await el('probe').getByRole('button',{name:'Restrain'}).count(),0)
   if(prefix==='el'){
    await page.click('#elsettings [data-model=regions]')
    await center(prefix)
    assert(await page.isDisabled('#rgCreate'))
    assert.match(await page.innerText('.regionNotice'),/exterior/)
    await page.click('#elsettings [data-model=props]')
   }
   await open()
   await panel.getByLabel('Keep side').selectOption({index:1})
   assert.match(await read(),/X ≤ 60 mm/)
   await panel.getByLabel('Peel axis').selectOption('Z')
   await panel.getByLabel('Peel position').press('Home')
   assert.match(await read(),/0\/4 cells/)
   await panel.getByLabel('Peel position').press('End')
   assert.match(await read(),/4\/4 cells/)
   await panel.getByLabel('Enable peel').uncheck()
   await esc()
   await center(prefix)
   if(prefix==='el'){
    assert(await el('probe').getByRole('button',{name:'Restrain'}).isVisible())
    await openModel(page,'Quad8','elements')
    assert(await el('Peel').isDisabled())
   }
  }
  assert.deepEqual(errors,[])
  console.log('Peel UI passed in Elements and Project · internal probes, assignment blocking, axis, position, side and restoration.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
