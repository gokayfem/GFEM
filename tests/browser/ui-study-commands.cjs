'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.setDefaultTimeout(8000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(pathToFileURL(join(__dirname,'../../dist/GFEM.html')).href)
  const open=id=>page.click('#pages [data-page='+id+']')
  const command=name=>page.locator('.sTools:visible').getByRole('button',{name,exact:true})
  for(const [id,slider] of [['heat','htTime'],['motion','motTime'],['coupon','cpTime'],['points','ptCursor']]){
   await open(id)
   if(id==='motion')await page.click('#motSolve')
   if(id==='coupon'){
    await page.fill('#cpE','198')
    await page.click('#cpSolve')
    await page.locator('#cpStatus').filter({hasText:'Solved'}).waitFor()
   }
   await command('End').click()
   assert.equal(await page.inputValue('#'+slider),await page.getAttribute('#'+slider,'max'))
   await command('Start').click()
   assert.equal(await page.inputValue('#'+slider),'0')
   if(id!=='points'){
    await command('Play').click()
    await command('Pause').click()
    assert.equal(await command('Play').locator('svg').count(),1)
   }
  }
  await open('cycle')
  await page.fill('#cyA','0.5')
  await command('Reset inputs').click()
  assert.equal(await page.inputValue('#cyA'),'1')
  const [file]=await Promise.all([page.waitForEvent('download'),command('Save plot').click()])
  assert.equal(file.suggestedFilename(),'GFEM-cycle.png')
  assert.equal(await file.failure(),null)
  await page.click('#examplesOpen')
  await page.selectOption('#sgWorkspace','import')
  await page.selectOption('#sgModel','arch')
  const [mesh]=await Promise.all([page.waitForEvent('download'),page.click('#sgDownload')])
  assert.equal(mesh.suggestedFilename(),'arch.msh')
  await page.click('#sgOpen')
  assert.equal(await page.innerText('#miName'),'Sample arch')
  await open('geometry')
  await page.click('#geoFront')
  await page.waitForSelector('#geoFront[aria-pressed=true]')
  await page.setViewportSize({width:390,height:810})
  const bar=page.locator('.gg-tools')
  await bar.getByRole('button',{name:'More commands'}).click()
  assert.ok(await bar.evaluate(b=>b.scrollLeft>0))
  await bar.getByRole('button',{name:'Previous commands'}).click()
  assert.equal(await bar.evaluate(b=>b.scrollLeft),0)
  await page.setViewportSize({width:940,height:810})
  for(const id of ['elements','project','geometry','printing','fluids','remesh','import']){
   await open(id)
   const bars=page.locator('#'+id+' :is(#elbar,#pjCommands,.gg-tools,.sp-bar,.sTools,.viewBar,.gg-views)')
   assert.ok(await bars.count())
   assert.ok(await bars.evaluateAll(nodes=>nodes.every(bar=>bar.scrollHeight<=bar.clientHeight+1)),id)
  }
  assert.deepEqual(errors,[])
  console.log('Study playback, form submission, plot download, camera and narrow command strips passed')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
