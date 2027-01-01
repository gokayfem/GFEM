'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {buffer}=require('node:stream/consumers')

// Probe a central patch so changing text cannot stand in for a rendered image.
function probe(){
 const sample=document.createElement('canvas')
 sample.width=sample.height=112
 const g=sample.getContext('2d',{willReadFrequently:true})
 window.readFilm=(image=document.querySelector('#msPreview'))=>{
  g.clearRect(0,0,112,112)
  g.drawImage(image,image.width*.15,image.height*.15,image.width*.7,image.height*.7,0,0,112,112)
  const rgba=g.getImageData(0,0,112,112).data
  const colors=new Set()
  let hash=0
  for(const word of new Uint32Array(rgba.buffer)){
   colors.add(word&0x00f8f8f8)
   hash=Math.imul(hash^word,16777619)
  }
  return {hash,colors:colors.size}
 }
 window.traceHashes=new Set()
 const status=document.querySelector('#msStatus')
 const observer=new MutationObserver(()=>{
  if(status.textContent.includes('Path tracing'))traceHashes.add(readFilm().hash)
 })
 observer.observe(status,{childList:true,subtree:true,characterData:true})
}

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 const page=await browser.newPage({viewport:{width:1220,height:800},acceptDownloads:true})
 const errors=[],downloads=[]
 page.on('pageerror',e=>errors.push(e.stack))
 page.on('download',d=>downloads.push(d.suggestedFilename()))
 page.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
 const ms=k=>page.locator('#ms'+k)
 const tab=k=>page.click('#mediaStudio [data-tab='+k+']')
 const film=async()=>{
  await require('./settle-preview.cjs')(page)
  return page.evaluate(()=>readFilm())
 }
 const rotor=()=>page.evaluate(()=>{
  const src=GFEMSources.project(),a=src.get(src.frame).triangles
  let hash=0
  for(const word of new Uint32Array(a.buffer,a.byteOffset,a.length))hash=Math.imul(hash^word,16777619)
  return {title:src.title,field:src.field,hi:src.hi,hash,triangles:a.length/24,
   state:localStorage.getItem('gfem-rotor-demo-v1'),panel:document.querySelector('#pjpanel').textContent}
 })
 async function finished(){
  await ms('Stop').waitFor({state:'hidden',timeout:180000})
  const text=await ms('Status').innerText()
  assert.match(text,/Traced/i)
  return text
 }
 try{
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  const before=await rotor()
  assert.match(before.title,/rotor/i)
  await page.click('#mediaOpen')
  await page.waitForSelector('#mediaStudio[open]')
  await ms('Aspect').selectOption('2')
  await ms('Size').selectOption('540')
  await ms('Labels').uncheck()
  await page.evaluate(probe)
  const raster=await film()
  assert.ok(raster.colors>40)
  await tab('Photo')
  await ms('Samples').selectOption('8')

  // Hold the first sample so that a fast GPU cannot finish before Stop.
  await page.evaluate(()=>{
   const trace=window.gfemTraceFrame
   window.gfemTraceFrame=args=>{
    window.gfemTraceFrame=trace
    return trace({...args,progress:async(i,n)=>{
     args.progress(i,n)
     await new Promise(r=>args.signal.addEventListener('abort',r,{once:true}))
    }})
   }
  })
  await ms('TraceExport').click()
  await ms('Status').filter({hasText:'Path tracing'}).waitFor()
  await ms('Stop').click()
  await ms('Stop').waitFor({state:'hidden'})
  assert.match(await ms('Status').innerText(),/cancel/i)
  assert.equal(downloads.length,0)

  await page.evaluate(()=>{traceHashes.clear()})
  await ms('TraceRender').click()
  const status=await finished()
  const traced=await film()
  const progressive=await page.evaluate(()=>traceHashes.size)
  assert.ok(progressive>=3,'Expected progressive path tracing, observed '+progressive+' distinct crops')
  assert.notEqual(traced.hash,raster.hash)
  assert.ok(traced.colors>40)
  assert.equal(downloads.length,0)
  await tab('Look')
  const mix=await ms('Blend').inputValue()
  await ms('Blend').fill(mix==='0'?'100':'0')
  assert.notEqual((await film()).hash,traced.hash)
  await ms('Blend').fill(mix)
  assert.deepEqual(await film(),raster,'Editing the shot should restore fast preview')
  await tab('Photo')
  const [download]=await Promise.all([
   page.waitForEvent('download',{timeout:180000}),
   (async()=>{
    await ms('TraceExport').click()
    await finished()
   })()
  ])
  assert.match(download.suggestedFilename(),/\.png$/i)
  const png=await buffer(await download.createReadStream())
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  const decoded=await page.evaluate(async base64=>{
   const image=new Image()
   image.src='data:image/png;base64,'+base64
   await image.decode()
   return {width:image.width,height:image.height,...readFilm(image)}
  },png.toString('base64'))
  assert.equal(decoded.width,540)
  assert.equal(decoded.height,540)
  assert.ok(decoded.colors>40)
  assert.equal(downloads.length,1)
  await page.click('#gfemBack')
  await page.waitForSelector('#mediaStudio[open]',{state:'hidden'})
  assert.deepEqual(await rotor(),before)
  assert.deepEqual(errors,[])
  console.log(status,before.triangles,'triangles,',progressive,'progressive samples,',png.length,'PNG bytes')
 }catch(error){
  console.error(errors,await ms('Status').textContent({timeout:1000}).catch(()=>'No Media dialog'))
  throw error
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
