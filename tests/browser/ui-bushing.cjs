'use strict'
const openModel=require('./open-model.cjs')
// Run against the HTML bundle, with the Playwright setup used by ui-elements.cjs.
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {buffer}=require('node:stream/consumers')
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.locator('#pages [data-page=elements]').click()
  await openModel(page,'Bushing2','elements')
  const panel=page.locator('#elpropslist')
  const field=name=>panel.getByRole('spinbutton',{name,exact:true})
  const edit=async(name,v)=>{
   const a=field(name)
   await a.fill(String(v))
   await a.press('Tab')
  }
  const menu=(name,value)=>panel.getByRole('combobox',{name,exact:true}).selectOption(value)
  const props=async()=>JSON.parse(await page.locator('#elsource').inputValue()).props
  const solve=async()=>{
   await page.locator('#elsolve').click()
   assert.match(await page.locator('#elstatus').innerText(),/^Solved/)
   const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#elresults').click()])
   return JSON.parse((await buffer(await dl.createReadStream())).toString()).result
  }
  await edit('Translation Y',0)
  assert.equal(await field('Translation Y').inputValue(),'1000')
  await edit('Rotation Z',-5)
  assert.equal((await props()).kr[2],100000)
  await edit('Translation Y',500)
  await edit('Rotation Z',200000)
  assert(await page.locator('#elresults').isDisabled())
  const tip=(await solve()).U[1]
  assert(Math.abs(tip[1]-.25)<1e-10&&Math.abs(tip[5]-.005)<1e-10)
  await menu('Local X','custom')
  await edit('Local X X',0)
  assert.deepEqual((await props()).dir,[1,0,0])
  await menu('Y reference','custom')
  await edit('Y reference X',1)
  await edit('Y reference Y',0)
  assert.deepEqual((await props()).ref,[1,1,0])
  await edit('Y reference Z',1)
  await edit('Y reference Y',0)
  await edit('Y reference X',0)
  await edit('Local X Y',1)
  await edit('Local X X',0)
  const rotated=await solve()
  assert(Math.abs(rotated.results[0].resultants[0].Fx-100)<1e-9)
  await menu('Local X','auto')
  await menu('Y reference','auto')
  assert.deepEqual(await props(),{kt:[2000,500,1500],kr:[200000,150000,200000]})
  await openModel(page,'Spring2','elements')
  assert.equal(await field('Translation Y').count(),0)
  assert.deepEqual(errors,[])
  console.log('Bushing property edits, validation, local frame and resolved loads passed')
 }finally{await browser.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1})
