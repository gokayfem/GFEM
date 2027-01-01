'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {text}=require('node:stream/consumers')
const assert=require('node:assert/strict')
const P=require('../../src/project/project')
const url=pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href
const KEY='gfem-project-v1'
function sample(name){
 const p=P.empty(name)
 P.addModel(p,P.example('structural').model)
 return p
}
const file=data=>({name:'p.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 const errors=[]
 async function session(viewport={width:1440,height:900}){
  const context=await browser.newContext({viewport,acceptDownloads:true})
  const open=async()=>{
   const page=await context.newPage()
   page.setDefaultTimeout(15000)
   page.on('pageerror',e=>errors.push(e.stack))
   page.on('dialog',d=>{errors.push('dialog '+d.type());d.dismiss()})
   await page.goto(url)
   return page
  }
  return {context,open,page:await open()}
 }
 const tab=(page,id)=>page.locator('#pages [data-page='+id+']').click()
 const stored=page=>page.evaluate(k=>localStorage.getItem(k),KEY)
 const live=page=>page.evaluate(()=>GFEMAgentProject.read().project)
 const named=(page,name)=>page.waitForFunction(n=>document.getElementById('pjname').value===n,name)
 const rename=async(page,name)=>{await page.fill('#pjname',name);await page.press('#pjname','Enter')}
 const warns=page=>page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented})
 const download=async(page,act)=>{
  const [f]=await Promise.all([page.waitForEvent('download'),act()])
  return text(await f.createReadStream())
 }
 const draft=async(page,key,ok)=>{
  for(let i=0;i<100;i++){
   if(ok(await page.evaluate(k=>GFEMStorage.db.get(k),key)))return
   await page.waitForTimeout(50)
  }
  assert.fail('Draft '+key+' was not stored')
 }
 const saved=page=>page.waitForFunction(()=>document.getElementById('pjstorage').textContent==='Inputs saved in browser')
 try{
  // Replaced projects survive reload on every replacement path.
  {
   const {context,page}=await session()
   await tab(page,'project')
   assert(await page.isHidden('#pjRestore'))
   await rename(page,'First')
   assert.equal(JSON.parse(await stored(page)).name,'First')
   assert.equal(await warns(page),false)
   await page.click('#pjnew')
   await page.click('#pjnew')
   await page.reload();await tab(page,'project')
   assert.equal((await live(page)).parts.length,0)
   await page.getByRole('button',{name:'Restore previous project'}).click()
   assert.equal((await live(page)).name,'First')
   assert.equal(JSON.parse(await stored(page)).name,'First')
   assert(await page.isHidden('#pjRestore'))
   await page.setInputFiles('#pjfile',file(sample('Second')))
   await named(page,'Second')
   await page.click('#pjRestore')
   assert.equal((await live(page)).name,'First')
   await page.click('#pjRestore')
   assert.equal((await live(page)).name,'Second')
   await page.evaluate(m=>GFEMStudioProject.replace(GFEMStudioProject.read(),m),P.example('structural').model)
   await page.reload();await tab(page,'project')
   assert.equal((await live(page)).name,'Studio · Hex8')
   await page.click('#pjRestore')
   assert.equal((await live(page)).name,'Second')
   await page.click('#pjForget')
   await page.reload();await tab(page,'project')
   assert(await page.isHidden('#pjRestore'))

   // Another tab's write is never overwritten.
   const other=await context.newPage()
   await other.goto(url);await tab(other,'project')
   await rename(other,'Other tab')
   await rename(page,'Mine')
   assert.equal(JSON.parse(await stored(page)).name,'Other tab')
   assert.match(await page.innerText('#pjStoreAlert'),/another tab/)
   assert.equal(await warns(page),true)
   assert.equal(JSON.parse(await download(page,()=>page.click('#pjStoreSave'))).name,'Mine')
   assert.equal(await warns(page),false)
   await context.close()
  }
  // Projects above the localStorage quota persist in IndexedDB.
  {
   const {context,page}=await session()
   await tab(page,'project')
   const big=sample('Big')
   big.parts[0].geometry={padding:'x'.repeat(6*1024*1024)}
   await page.setInputFiles('#pjfile',file(big))
   await named(page,'Big');await saved(page)
   assert((await stored(page)).length<100)
   assert.equal(await warns(page),false)
   await rename(page,'Big 2');await saved(page)
   await page.reload();await tab(page,'project')
   await named(page,'Big 2')
   assert.equal((await live(page)).parts[0].geometry.padding.length,6*1024*1024)
   assert.match(await page.textContent('#pjstorage'),/Restored/)
   const other=await context.newPage()
   await other.goto(url);await tab(other,'project');await named(other,'Big 2')
   await rename(other,'Big 3');await saved(other)
   await rename(page,'Stale')
   assert.match(await page.innerText('#pjStoreAlert'),/another tab/)
   await other.click('#pjnew')
   assert.equal(JSON.parse(await stored(other)).parts.length,0)
   await other.waitForFunction(k=>GFEMStorage.marked(localStorage.getItem(k+'-previous')),KEY)
   await other.reload();await tab(other,'project')
   await other.click('#pjRestore');await named(other,'Big 3');await saved(other)
   await context.close()
  }
  // Unreadable saves can be downloaded. Failures are visible on narrow screens.
  {
   const {context,page}=await session({width:390,height:800})
   const bad='{"format":"gfem-project","version":2}'
   await page.evaluate(([k,v])=>localStorage.setItem(k,v),[KEY,bad])
   await tab(page,'project')
   assert(await page.isVisible('#pjStoreAlert'))
   assert.equal(await warns(page),false)
   assert.equal(await download(page,()=>page.click('#pjStoreRecover')),bad)
   await rename(page,'After')
   assert.equal(await stored(page),bad)
   assert.equal(await warns(page),true)
   await page.click('#pjStoreDiscard')
   assert.equal(JSON.parse(await stored(page)).name,'After')
   assert.equal(await warns(page),false)
   await page.evaluate(()=>{
    Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')}
    IDBObjectStore.prototype.put=()=>{throw new DOMException('full','QuotaExceededError')}
   })
   await rename(page,'Lost')
   await page.locator('#pjStoreAlert').filter({hasText:'Autosave failed'}).waitFor()
   const box=await page.locator('#pjStoreAlert').boundingBox()
   assert(box.width>300&&box.x>=0&&box.x+box.width<=391)
   assert.equal(await warns(page),true)
   await context.close()
  }
  // Elements drafts and recovery of a replaced model.
  {
   const {context,page}=await session()
   const source=async()=>JSON.parse(await page.inputValue('#elsource'))
   const nu=page.locator('#elprops').getByRole('spinbutton',{name:'Poisson ratio'})
   await openModel(page,'Hex8','elements')
   await openModel(page,'Tet4','elements')
   assert(await page.isHidden('#elementsRestore'))
   await openModel(page,'Hex8','elements')
   await nu.fill('0.21');await nu.press('Tab')
   await openModel(page,'Tet4','elements')
   assert.equal((await source()).type,'Tet4')
   await page.click('#elementsRestore')
   assert.equal((await source()).props.nu,0.21)
   await draft(page,'gfem-draft-elements',d=>d?.type==='Hex8')
   await page.reload()
   await tab(page,'elements')
   assert.equal(await page.inputValue('#eltype'),'Lug')
   await page.getByRole('button',{name:'Restore draft'}).click()
   assert.equal((await source()).props.nu,0.21)
   assert.equal(await page.inputValue('#eltype'),'Hex8')
   await context.close()
  }
  // Geometry drafts, including unapplied edits.
  {
   const {context,page}=await session()
   await tab(page,'geometry')
   await page.click('#geoNew')
   await page.fill('#geoName','Kept cylinder');await page.click('#geoBuild')
   await page.fill('#geoName','Pending name')
   await draft(page,'gfem-draft-geometry',d=>d?.pending?.includes('Pending name'))
   await page.reload();await tab(page,'geometry')
   assert.match(await page.innerText('#geoLabel'),/Radial engine/)
   await page.click('#geometryRestore')
   assert.equal(await page.innerText('#geoLabel'),'Kept cylinder')
   assert.equal(await page.inputValue('#geoName'),'Pending name')
   await page.click('#geoBuild')
   assert.equal(await page.innerText('#geoLabel'),'Pending name')
   await draft(page,'gfem-draft-geometry',d=>d?.name==='Pending name')
   await page.reload();await tab(page,'geometry')
   await page.click('#geometryDiscard')
   assert.equal(await page.evaluate(()=>GFEMStorage.db.get('gfem-draft-geometry')),undefined)
   await context.close()
  }
  assert.deepEqual(errors,[])
  console.log('Project recovery, IndexedDB autosave, conflicts, storage errors and workspace drafts passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
