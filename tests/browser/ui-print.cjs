'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {mkdirSync}=require('node:fs')
const {buffer}=require('node:stream/consumers')

async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
 page.setDefaultTimeout(12000)
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 const directory=process.env.GFEM_PREVIEW_DIR
 async function shot(label){
  if(!directory)return
  mkdirSync(directory,{recursive:true})
  await page.screenshot({path:join(directory,'print-'+label+'.png')})
 }
 const id=name=>page.locator('#pr'+name)
 const tab=name=>page.locator('#printing [data-pr='+name+']').click()
 const checked=()=>page.locator('#prView:enabled').waitFor()
 const view=value=>id('View').selectOption(value)
 async function exportsEnabled(enabled){
  for(const format of ['STL','3MF'])assert.equal(await id(format).isEnabled(),enabled,format)
 }
 async function edit(name,value){
  await id(name).fill(value)
  await exportsEnabled(false)
  await id(name).press('Tab')
  await checked()
 }
 async function block(name){
  await id('Name').filter({hasText:name}).waitFor()
  await checked()
  assert.equal(await id('Size').textContent(),'30 × 20 × 10 mm')
  assert.match(await id('Brief').textContent(),/^50 layers .*Geometry checked/)
  assert(await id('View').locator('[value=stress]').isDisabled())
  await exportsEnabled(true)
  await tab('Check')
  const stats=await id('Stats').locator('label').evaluateAll(rows=>Object.fromEntries(
   rows.map(row=>Array.from(row.children,span=>span.textContent))))
  assert.equal(stats.Triangles,'12')
  assert.equal(stats.Volume,'6 cm³')
  assert.equal(stats['Open edges'],'0')
  assert.equal(stats['Fits build volume'],'Yes')
 }
 async function open(file){
  const chooser=page.waitForEvent('filechooser')
  await id('Open').click()
  await (await chooser).setFiles(file)
 }
 try{
  await page.goto(pathToFileURL(join(__dirname,'../../dist/GFEM.html')).href+'#print')
  await page.locator('#printing').waitFor()
  assert.equal(await page.locator('#pages [aria-current=page]').getAttribute('data-page'),'printing')
  await checked()
  assert.equal(await id('Source').inputValue(),'lab')
  await view('stress')
  assert.match(await id('Legend').textContent(),/Peak von Mises .* [\d.]+ MPa/)
  await tab('Study')
  assert.match(await id('Study').textContent(),/peak utilization/)
  await shot('stress')
  await tab('Setup')
  await id('Pattern').selectOption('stress')
  await checked()
  assert.equal(await id('View').inputValue(),'layers')
  await id('Section').waitFor()
  await page.waitForFunction(()=>document.getElementById('prSection').width>300)
  await shot('weighted')
  await view('solid')

  await openModel(page,'block','printing')
  await block('Test block')
  assert.equal(await id('Rank').locator('button').count(),6)
  await id('Wire').check()
  await id('Bed').uncheck()
  await id('Fit').click()
  await id('Reset').click()
  await id('Bed').check()
  await view('wall')
  assert.match(await id('Legend').textContent(),/Samples < 0.8 mm/)
  await shot('block')
  await tab('Setup')
  await id('Up').selectOption('+X')
  await checked()
  assert.equal(await id('Size').textContent(),'10 × 20 × 30 mm')
  await id('Up').selectOption('+Z')
  await checked()
  await edit('Layer','0.5')
  await view('layers')
  await id('Section').waitFor()
  assert(await id('Fit').isDisabled())
  await id('Index').press('End')
  await id('Depth').filter({hasText:'20 / 20 · 9.75 mm'}).waitFor()
  // The depth label updates before the worker returns the actual section.
  await page.waitForFunction(()=>{
   const c=document.getElementById('prSection')
   const row=c.getContext('2d').getImageData(0,Math.floor(c.height/2),c.width,1).data
   return row.some((r,i)=>i%4===0&&r<80&&row[i+2]>120)
  })
  await shot('layers')
  await view('solid')
  await edit('Layer','0.2')
  await edit('X','5')
  await id('Check').waitFor()
  assert.match(await id('Issues').textContent(),/Outside the build volume/)
  await exportsEnabled(false)
  await tab('Setup')
  await edit('X','220')
  await exportsEnabled(true)

  for(const format of ['STL','3MF']){
   const pending=page.waitForEvent('download')
   await id(format).click()
   const download=await pending
   const name='Test-block.'+format.toLowerCase()
   assert.equal(download.suggestedFilename(),name)
   const bytes=await buffer(await download.createReadStream())
   if(format==='STL')assert.equal(bytes.length,84+12*50)
   else assert.equal(bytes.toString('ascii',0,2),'PK')
   await open({name,mimeType:'application/octet-stream',buffer:bytes})
   await block(name)
  }

  const code='G21\nG90\nM82\nG0 Z0.2 F600\nG0 X1 Y1\nG1 X21 E1\nG0 Z0.4\nG1 Y21 E2'
  await open({name:'sample.gcode',mimeType:'text/plain',buffer:Buffer.from(code)})
  await id('Brief').filter({hasText:'sample.gcode'}).waitFor()
  await checked()
  assert.equal(await id('View').inputValue(),'paths')
  assert.match(await id('Size').textContent(),/Read-only/)
  await exportsEnabled(false)
  await id('Index').press('End')
  await id('Depth').filter({hasText:'2 / 2 · 0.4 mm'}).waitFor()
  assert(await id('Geometry').isHidden())
  assert.match(await id('Moves').textContent(),/20 × 20 mm/)
  await shot('gcode')
  await view('solid')
  await exportsEnabled(true)
  const tetra=await page.evaluate(()=>Array.from(PrintSTL.write({
   vertices:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],
   faces:[[0,1,2],[0,1,3],[1,2,3],[2,0,3]]
  })))
  await open({name:'winding.stl',mimeType:'application/octet-stream',buffer:Buffer.from(tetra)})
  await id('Name').filter({hasText:'winding.stl'}).waitFor()
  await checked()
  await exportsEnabled(false)
  await id('Repair').click()
  await page.locator('#prUndo:enabled').waitFor()
  await checked()
  await exportsEnabled(true)
  await id('Undo').click()
  await checked()
  await exportsEnabled(false)
  await require('./print-3mf.cjs')(page)
  await require('./print-design.cjs')(page,shot)
  assert.deepEqual(errors,[])
 }catch(error){
  await shot('error')
  console.error(await id('Status').allTextContents(),errors)
  throw error
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
