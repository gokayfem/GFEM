// Browser check on built-in graded meshes. Optional GFEM_PREVIEW_DIR.
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const rows=require('../../examples/local-study.json')
;(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const p=await b.newPage({viewport:{width:1380,height:930}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../../dist/GFEM.html'))).href)
  const solved=async()=>{
   await p.locator('#elcancel').waitFor({state:'hidden',timeout:90000})
   assert.match(await p.locator('#elstatus').innerText(),/^Solved/)
  }
  async function shot(name){
   if(!process.env.GFEM_PREVIEW_DIR)return
   await p.waitForTimeout(250)
   await p.screenshot({path:path.join(process.env.GFEM_PREVIEW_DIR,name+'.png')})
  }
  await p.click('[data-page=elements]')
  await openModel(p,'Modes','elements');await solved()
  await p.getByLabel('Vibration mode').selectOption('3')
  await shot('v7-Modes')
  await openModel(p,'HardLocal','elements');await solved()
  await p.selectOption('#elquantity','vm')
  await p.getByRole('button',{name:'Contact map'}).click()
  await p.getByLabel('History response').selectOption('forceZ')
  const levels=p.getByLabel('Crown / bulk')
  for(const id of [4,6,0]){
   if(id!==4){await levels.selectOption(String(id));await solved()}
   const m=JSON.parse(await p.inputValue('#elsource'))
   assert.equal(m.elements.length,rows[id].cells)
   assert.equal(m.contact.method,'hard')
   assert.equal(m.supports[0].values[2],-.12)
   assert.match(await p.innerText('#eldata'),new RegExp(String(+rows[id].contact_z_N.toPrecision(6))))
   assert(await p.locator('#elcontactmap').isVisible())
   if(id===4)await shot('v7-Lug')
  }
  await p.locator('#eldata summary').click()
  assert.equal(await p.locator('#eldata tr').count(),rows.length+1)
  const box=await p.locator('#elcontactmap canvas').boundingBox()
  await p.mouse.click(box.x+box.width*.49,box.y+box.height*.38)
  assert.match(await p.innerText('#elprobe strong'),/Tet10/)
  assert.deepEqual(errors,[])
  console.log('Local lug remeshing, benchmark forces, study table and map probe passed')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
