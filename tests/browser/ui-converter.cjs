'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const Q=require('../../src/materials/quantities')
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const dialog=page.locator('#unitConverter'),q=id=>page.locator('#uc'+id)
  const fill=text=>q('Value').fill(text),result=()=>q('Result').inputValue()
  await page.locator('#unitConvert').click()
  assert(await dialog.isVisible())
  assert(!(await page.locator('main').isVisible()))
  assert.equal(await q('Kind').locator('option').count(),Object.keys(Q.families).length)
  for(const [key,{units}] of Object.entries(Q.families)){
   await q('Kind').selectOption(key)
   assert.equal(await result(),String(Q.convert(1,key,units[0],units[1])))
   assert.deepEqual(await dialog.locator('tbody td:last-child').allTextContents(),
    units.map(u=>String(Number(Q.convert(1,key,units[0],u).toPrecision(12)))))
  }
  await q('Kind').selectOption('length')
  await fill('2 inches')
  await dialog.getByRole('button',{name:'Convert to mm',exact:true}).click()
  assert.equal(await result(),'50.8')
  await q('Swap').click()
  assert.equal(await q('From').inputValue(),'mm')
  assert.equal(await q('Value').inputValue(),'50.8')
  assert.equal(await q('To').inputValue(),'in')
  assert(Math.abs(Number(await result())-2)<1e-12)
  for(const text of ['1 IN','2 kN','1,3','1e400']){
   await fill(text)
   assert.equal(await result(),'')
   assert(await q('Error').innerText())
   assert(await q('Copy').isDisabled())
   assert(await q('Swap').isDisabled())
  }
  await q('Kind').selectOption('temperature')
  await fill('32 °F')
  assert.equal(await result(),'273.15')
  await q('Kind').selectOption('deltaTemperature')
  assert(Math.abs(Number(await result())-32*5/9)<1e-12)
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
   writeText:async s=>{window.copied=s}
  }}))
  await q('Copy').click()
  assert.equal(await page.evaluate(()=>window.copied),await result())
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:null}))
  await q('Copy').click()
  assert.match(await q('Status').innerText(),/selected/)
  assert(await q('Result').evaluate(x=>x.selectionStart===0&&x.selectionEnd===x.value.length))
  await page.keyboard.press('Escape')
  assert(await page.locator('main').isVisible())
  await page.keyboard.press('Control+k')
  await page.locator('#gfemCommands input').fill('Unit converter')
  await page.keyboard.press('Enter')
  await dialog.waitFor()
  await q('Kind').selectOption('specificHeat')
  await fill('5')
  for(const width of [1440,881,600,375]){
   await page.setViewportSize({width,height:720})
   assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth),width+'px layout')
  }
  await page.locator('#gfemBack').click()
  assert(await page.locator('main').isVisible())
  assert.deepEqual(errors,[])
  console.log('Unit converter checks passed')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
