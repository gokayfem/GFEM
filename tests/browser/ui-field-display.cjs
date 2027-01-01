'use strict'
const openModel=require('./open-model.cjs')
// Run after build-web.js with the same Playwright settings as ui-camera.cjs.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {buffer}=require('node:stream/consumers')

// Canvas compositing may round a channel differently between draws.
function assertSameColor(a,b){assert.ok(a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<=2),a+' != '+b)}

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1580,height:1040},acceptDownloads:true})
  page.setDefaultTimeout(12000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  for(const [name,prefix] of [['elements','el'],['project','pj']]){
   const id=k=>page.locator('#'+prefix+k)
   await page.locator('[data-page='+name+']').click()
   if(name==='project'){
    await id('new').click()
    await openModel(page,'structural','project')
    await id('run').click()
    await id('cancel').waitFor({state:'hidden'})
    await id('field').selectOption('u')
   }else{
    await openModel(page,'Hex8','elements')
    await id('quantity').selectOption('u')
   }
   await id('Render').click()
   const panel=id('RenderPanel'),quality=panel.getByLabel('Quality'),palette=panel.getByLabel('Palette')
   const dimensions=()=>id('gpu').evaluate(c=>[c.width,c.height])
   const report=msg=>panel.locator('output').filter({hasText:msg}).waitFor()
   await report('WebGL 2')
   await quality.selectOption('fast')
   const fast=await dimensions()
   await quality.selectOption('fine')
   const fine=await dimensions()
   assert.ok(fine.every((n,i)=>n>fast[i]))
   await panel.getByLabel('Light field surfaces').uncheck()
   await panel.getByLabel('Isolines').check()
   await palette.selectOption('classic')
   const legend=()=>id('ink').evaluate(c=>{
    const g=c.getContext('2d')
    return Array.from(g.getImageData(30*c.width/c.clientWidth,82*c.height/c.clientHeight,1,1).data)
   })
   const classic=await legend()
   await palette.selectOption('sequential')
   const sequential=await legend()
   assert.ok(classic[0]>classic[1]&&sequential[1]>classic[1]+80,'palette should recolor the legend')
   const [download]=await Promise.all([page.waitForEvent('download'),panel.getByText('Save PNG').click()])
   assert.match(download.suggestedFilename(),/\.png$/)
   const data=await buffer(await download.createReadStream())
   const image=await id('gpu').evaluate(async(c,png)=>{
    const img=new Image()
    img.src='data:image/png;base64,'+png
    await img.decode()
    const out=document.createElement('canvas'),w=out.width=img.width,h=out.height=img.height
    const g=out.getContext('2d'),d=w/c.clientWidth
    g.drawImage(img,0,0)
    const pixels=g.getImageData(0,0,w,h).data
    // Ignore all legend, ruler and axis pixels when looking for the rendered part.
    let count=0,nearest=Infinity,point
    for(let y=Math.floor(h*.12);y<h*.88;y+=3)for(let x=Math.floor(w*.25);x<w*.85;x+=3){
     const k=(y*w+x)*4,r=pixels[k],green=pixels[k+1],b=pixels[k+2]
     if(Math.max(r,green,b)-Math.min(r,green,b)<70)continue
     count++
     const dist=(x-w*.55)**2+(y-h*.5)**2
     if(dist<nearest){nearest=dist;point={x:x/d,y:y/d}}
    }
    return {dims:[w,h],count,point,legend:Array.from(g.getImageData(30*d,82*d,1,1).data)}
   },data.toString('base64'))
   assert.deepEqual(image.dims,fine)
   assertSameColor(image.legend,sequential)
   assert.ok(image.count>100,'missing field in PNG')
   await panel.getByText('Close').click()
   await id('ink').click({position:image.point})
   await id('probe').waitFor()
   assert.ok((await id('probe').textContent()).trim())
   await id('Render').click()
   const afterPick=await dimensions()
   const canLose=await id('gpu').evaluate(c=>{
    window.loss=c.getContext('webgl2').getExtension('WEBGL_lose_context')
    window.loss?.loseContext()
    return !!window.loss
   })
   if(canLose){
    await report('Software preview')
    await page.evaluate(()=>window.loss.restoreContext())
    await report('WebGL 2')
    assert.deepEqual(await dimensions(),afterPick)
    assertSameColor(await legend(),sequential)
    assert.equal(await id('gpu').evaluate(c=>c.getContext('webgl2').getError()),0)
   }
   await panel.getByText('Close').click()
   assert.deepEqual(errors,[])
   console.log(name,'Fast',fast,'Fine',fine,'PNG, palette and pick passed, restoration',canLose?'passed':'unavailable')
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
