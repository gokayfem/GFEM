'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {buffer}=require('node:stream/consumers')

// The same pixel checks cover both the preview and a decoded downloaded PNG.
function pixels(base64){
 function sample(image){
  const c=document.createElement('canvas')
  c.width=240;c.height=135
  const g=c.getContext('2d',{willReadFrequently:true})
  g.drawImage(image,0,0,c.width,c.height)
  const a=g.getImageData(0,0,c.width,c.height).data
  const colors=new Set()
  let opaque=0,orange=0,hash=0
  for(let i=0;i<a.length;i+=4){
   if(a[i+3]>200){
    opaque++
    colors.add((a[i]>>3)*1024+(a[i+1]>>3)*32+(a[i+2]>>3))
    if(a[i]>180&&a[i+1]>65&&a[i+1]<180&&a[i+2]<100)orange++
   }
   hash=Math.imul(hash^a[i]^a[i+1]<<8^a[i+2]<<16^a[i+3]<<24,16777619)
  }
  return {colors:colors.size,opaque,orange,hash}
 }
 if(!base64)return sample(document.getElementById('msPreview'))
 const image=new Image()
 image.src='data:image/png;base64,'+base64
 return image.decode().then(()=>sample(image))
}

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
 const errors=[],downloads=[]
 page.on('pageerror',e=>errors.push(e.stack))
 page.on('download',d=>downloads.push(d.suggestedFilename()))
 page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 const el=k=>page.locator('#ms'+k)
 const tab=k=>page.locator('#mediaStudio [data-tab='+k+']').click()
 const select=(k,v)=>el(k).selectOption(String(v))
 const set=(k,v)=>el(k).fill(String(v))
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 const preview=async()=>{await settle();return page.evaluate(pixels)}
 async function download(k){
  const [file]=await Promise.all([page.waitForEvent('download'),el(k).click()])
  return buffer(await file.createReadStream())
 }
 async function load(bytes){
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),el('Load').click()])
  await chooser.setFiles({name:'shot.json',mimeType:'application/json',buffer:bytes})
 }
 const rotor=()=>page.evaluate(()=>{
  const source=GFEMSources.project(),a=source.get(source.frame).triangles
  let hash=0
  for(const word of new Uint32Array(a.buffer,a.byteOffset,a.length))hash=Math.imul(hash^word,16777619)
  return {title:source.title,field:source.field,hi:source.hi,count:a.length/8,hash,
   wire:document.querySelector('#pjwire').checked,panel:document.querySelector('#pjpanel').textContent,
   storage:localStorage.getItem('gfem-rotor-demo-v1')}
 })
 try{
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  const before=await rotor()
  assert.match(before.title,/rotor/i)
  assert(Math.abs(before.hi-.051794)<.00001)
  await page.click('#mediaOpen')
  await page.waitForSelector('#mediaStudio[open]')
  assert.match(await el('Subject').innerText(),/rotor/i)
  await select('Aspect',0)
  await select('Size',540)
  await select('Stage',3)
  await el('Labels').uncheck()
  await select('Section',0)
  const full=await preview()
  assert(full.colors>80&&full.opaque>1200&&full.opaque<22000,JSON.stringify(full))
  await select('Section',1)
  await el('Caps').check()
  await page.locator('#msAxes button').first().click()
  await set('Cut',0)
  const cut=await preview()
  assert(cut.opaque<full.opaque*.85&&cut.opaque>full.opaque*.15,JSON.stringify({full,cut}))
  await el('Caps').uncheck()
  const noCaps=await preview()
  assert(cut.orange>noCaps.orange+10,JSON.stringify({cut,noCaps}))
  await el('Caps').check()
  await select('Section',0)
  await tab('Motion')
  await select('Camera',3)
  await page.click('#msPoses [data-key=a]')
  await set('Yaw',12)
  await page.click('#msPoses [data-key=b]')
  await set('Yaw',118)
  await set('Seek',0)
  const initial=await preview()
  await set('Seek',10000)
  assert.notEqual((await preview()).hash,initial.hash)
  await set('Seek',0)
  await el('Play').click()
  await page.waitForFunction(()=>Number(document.querySelector('#msSeek').value)>0)
  await el('Play').click()
  const stopped=await el('Seek').inputValue()
  await settle()
  assert.equal(await el('Seek').inputValue(),stopped)
  await select('Seconds',4)
  const recipe=await download('Recipe')
  const parsed=JSON.parse(recipe)
  assert.equal(parsed.format,'gfem-shot')
  assert.equal(parsed.settings.a.yaw,12)
  assert.equal(parsed.settings.b.yaw,118)
  await select('Seconds',2)
  await load(recipe)
  await page.waitForFunction(()=>document.querySelector('#msSeconds').value==='4')
  const legacy=structuredClone(parsed)
  delete legacy.settings.temporal
  await load(Buffer.from(JSON.stringify(legacy)))
  await page.waitForFunction(()=>document.querySelector('#msTemporal').checked===false)
  await load(recipe)
  await page.waitForFunction(()=>document.querySelector('#msTemporal').checked===true)
  const bad=structuredClone(parsed)
  bad.settings.b.zoom=9999
  bad.settings.seconds=2
  await load(Buffer.from(JSON.stringify(bad)))
  await page.waitForSelector('#msStatus.error')
  assert.equal(await el('Seconds').inputValue(),'4')
  await load(recipe)
  await page.waitForSelector('#msStatus.error',{state:'hidden'})
  await load(Buffer.from('{'))
  await page.waitForSelector('#mediaStudio .error')
  assert.equal(await el('Seconds').inputValue(),'4')
  await load(recipe)
  await page.waitForSelector('#mediaStudio .error',{state:'hidden'})
  await set('Seek',5000)
  await select('Export','png')
  const png=await download('Save')
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[960,540])
  const decoded=await page.evaluate(pixels,png.toString('base64'))
  assert(decoded.colors>80&&decoded.opaque>1200&&decoded.opaque<22000,JSON.stringify(decoded))
  await select('Export','glb')
  const glb=await download('Save')
  assert.equal(glb.readUInt32LE(0),0x46546c67)
  assert.equal(glb.readUInt32LE(8),glb.length)
  const doc=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString())
  assert.equal(doc.scenes[0].extras.range[1],before.hi)
  assert.equal(doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION].count,before.count)
  assert.equal(doc.animations[0].channels[0].target.path,'weights')
  await select('Export','zip')
  await el('Save').click()
  await el('Stop').click()
  await el('Stop').waitFor({state:'hidden'})
  assert.match(await el('Status').innerText(),/cancel/i)
  assert(await el('Save').isEnabled())
  assert.equal(downloads.length,3)
  for(const [width,height] of [[1024,720],[390,844],[820,375]]){
   await page.setViewportSize({width,height})
   await settle()
   const bad=await page.evaluate(()=>{
    const root=document.getElementById('mediaStudio')
    const nodes=[root,...root.querySelectorAll('.mediaTools,.mediaDesk,.msPlayerBar,.mediaEdit')]
    return nodes.filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.className)
   })
   assert.deepEqual(bad,[],'Overflow at '+width+'x'+height+' in '+bad)
   const box=await el('Preview').boundingBox()
   assert(box.width>140&&box.height>70,JSON.stringify(box))
  }
  await page.setViewportSize({width:1440,height:900})
  await page.click('#gfemBack')
  await page.waitForSelector('#mediaStudio[open]',{state:'hidden'})
  await settle()
  assert.deepEqual(await rotor(),before)
  await page.click('#mediaOpen')
  await page.waitForSelector('#mediaStudio[open]')
  await select('Size',540)
  await select('Export','zip')
  await el('Save').click()
  await el('Stop').waitFor()
  await page.keyboard.press('Escape')
  await page.waitForSelector('#mediaStudio[open]',{state:'hidden'})
  await settle()
  assert.equal(downloads.length,3)
  assert.deepEqual(await rotor(),before)
  assert.deepEqual(errors,[])
  console.log('Rotor Media passed: live preview, section caps, poses, playback, recipes, PNG, GLB, cancellation, responsive layout, project state')
 }catch(error){
  console.error(errors,await el('Status').textContent({timeout:1000}).catch(()=>'Media unavailable'))
  if(process.env.GFEM_PREVIEW_DIR)await page.screenshot({path:join(process.env.GFEM_PREVIEW_DIR,'media-studio-error.png')})
  throw error
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
