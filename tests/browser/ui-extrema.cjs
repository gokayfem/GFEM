'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {buffer}=require('node:stream/consumers')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1500,height:980},acceptDownloads:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  for(const [name,prefix] of [['elements','el'],['project','pj']]){
   const id=k=>page.locator('#'+prefix+k)
   await page.locator('#pages [data-page='+name+']').click()
   const btn=id('Extrema'),field=id(prefix==='pj'?'field':'quantity')
   if(prefix==='pj'){
    await id('new').click()
    await openModel(page,'structural','project')
    await id('run').click()
    await id('cancel').waitFor({state:'hidden'})
   }else{
    await openModel(page,'Hex20','elements')
    await page.locator('#elresults:enabled').waitFor({state:'attached'})
   }
   await field.selectOption('u')
   assert.equal(await btn.getAttribute('aria-pressed'),'false')
   await btn.click()
   assert.equal(await btn.getAttribute('aria-pressed'),'true')
   assert.match(await btn.getAttribute('title'),/Min · Node [1-9]\d* · 0 mm\nMax · Node [1-9]\d* · [\d.e+-]+ mm/)
   await id('Render').click()
   const [download]=await Promise.all([page.waitForEvent('download'),id('RenderPanel').getByText('Save PNG').click()])
   const png=await buffer(await download.createReadStream())
   const count=await page.evaluate(async base64=>{
    const image=new Image()
    image.src='data:image/png;base64,'+base64
    await image.decode()
    const canvas=document.createElement('canvas')
    canvas.width=image.width;canvas.height=image.height
    const ctx=canvas.getContext('2d')
    ctx.drawImage(image,0,0)
    const pixels=ctx.getImageData(0,0,image.width,image.height).data
    let min=0,max=0
    for(let i=0;i<pixels.length;i+=4){
     const rgb=pixels[i]*65536+pixels[i+1]*256+pixels[i+2]
     if(rgb===0x1669a2)min++
     if(rgb===0xb33d26)max++
    }
    return [min,max]
   },png.toString('base64'))
   assert.ok(count.every(v=>v>20),'both markers should be exported')
   await page.keyboard.press('Escape')
   await field.selectOption('vm')
   assert.match(await btn.getAttribute('title'),/Max · Element [1-9]\d* · [\d.e+-]+ MPa/)
   await field.selectOption('bc')
   assert.ok(await btn.isDisabled())
   if(prefix==='el'){
    await field.selectOption('pressure')
    assert.ok(await btn.isDisabled())
    await field.selectOption('u')
    await id('Peel').click()
    const peel=id('PeelPanel').getByLabel('Enable peel')
    await peel.check()
    assert.ok(await btn.isDisabled())
    await peel.uncheck()
    assert.equal(await btn.getAttribute('aria-pressed'),'true')
    await page.keyboard.press('Escape')
   }
   console.log(name,'extrema and PNG passed')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
