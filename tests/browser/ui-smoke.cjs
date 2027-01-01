'use strict'
const openModel=require('./open-model.cjs')
// Run after build-web.js. PLAYWRIGHT_MODULE may name an external installation.
// BROWSER_CHANNEL defaults to msedge. Pass a built HTML path as argv[2].
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {buffer}=require('node:stream/consumers')

async function run(){
 const channel=process.env.BROWSER_CHANNEL || 'msedge'
 const browser=await chromium.launch({
  channel:channel==='edge'?'msedge':channel,
  args:['--enable-unsafe-swiftshader']
 })
 const errors=[]
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
  page.setDefaultTimeout(10000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('dialog',async dialog=>{errors.push(dialog.message());await dialog.dismiss()})
  const loc=id=>page.locator('#'+id)
  const click=id=>loc(id).click()
  const loadCase=k=>openModel(page,String(k),'lab')
  const panel=name=>page.locator('#ribbon [data-tab='+name+']').click()
  const read=id=>loc(id).textContent()
  const edit=async(id,value)=>{
   await loc(id).fill(String(value))
   await loc(id).press('Tab')
  }
  const solved=async()=>{
   assert.match(await read('status'),/balance passed/i)
   for(const id of ['vtk','native','refine'])assert(await loc(id).isEnabled(),id)
  }
  async function download(button,ext){
   const [file]=await Promise.all([page.waitForEvent('download'),click(button)])
   assert(file.suggestedFilename().endsWith('.'+ext))
   return buffer(await file.createReadStream())
  }
  async function moduleTab(id){
   await page.locator('#pages [data-page='+id+']').click()
   assert.equal(await page.locator('main > section:visible').count(),1)
   assert(await loc(id).isVisible(),id)
  }
  async function openCase(data,shape){
   const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('open')])
   await chooser.setFiles({name:'edited.json',mimeType:'application/json',buffer:data})
   await page.waitForFunction(k=>document.querySelector('#arch').value===k,shape)
   await solved()
   assert.deepEqual(JSON.parse(await download('save','json')),JSON.parse(data))
  }
  async function roundTrip(){
   const shape=await loc('arch').inputValue()
   const data=await download('save','json')
   await loadCase(1)
   await openCase(data,shape)
   return JSON.parse(data)
  }
  const map=async()=>{
   if(!(await loc('bore').isVisible()))await page.locator('[data-dock=bore]').click()
   assert(await loc('bore').isVisible())
   return read('bore')
  }

  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  assert.equal(await loc('example').inputValue(),'8')
  assert.match(await read('progress'),/Solved/)
  assert(await page.locator('.leaf.selected[data-key=stress]').isVisible())
  assert(await loc('resultBox').isVisible())
  assert(!(await loc('modelBox').isVisible()))
  assert.match(await read('extents'),/Sampled stress peak/)
  await solved()
  assert.match((await download('native','gfem')).toString(),/^GFEM2 1365 768\s/)
  await loc('field').selectOption('3')
  assert.match(await read('scope'),/Pressure/)
  assert.match(await map(),/Pin contact.*Nodes.*Peak 60\.46/s)
  const tile=page.locator('.bmTile')
  assert.equal(await tile.count(),99) // 32 nodal angles + repeated seam on 3 levels
  await tile.first().hover()
  assert.match(await page.locator('.bmRead').textContent(),/−180°.* 0 MPa/)
  await tile.nth(16).click()
  assert.match(await page.locator('.bmRead').textContent(),/^0°/)
  await page.locator('.bmGrid').press('ArrowRight')
  assert.match(await page.locator('.bmRead').textContent(),/^11\.25°/)
  await panel('bc')
  await edit('pin_gap',.12)
  assert.match(await read('status'),/Pin disengaged/)
  assert.match(await map(),/Peak 0 MPa/)
  await edit('pin_dx',.16)
  await solved()
  assert.doesNotMatch(await read('status'),/Pin disengaged/)
  assert.doesNotMatch(await map(),/Peak 0 MPa/)

  for(const [k,part,key,value,ncells] of [
   [8,'eye','spacing',90,768],[9,'shaft','length',160,768],[10,'flange','length',60,600]
  ]){
   if(k!==8)await loadCase(k)
   await panel('geo')
   const id='geo_'+key,initial=await loc(id).inputValue()
   await edit(id,value)
   await solved()
   await click('undo')
   assert.equal(await loc(id).inputValue(),initial)
   await edit(id,-1)
   assert.match(await read('progress'),/blocked/i)
   for(const name of ['save','refine','native','vtk','gmsh'])assert(await loc(name).isDisabled(),name)
   await click('undo')
   assert.equal(await loc(id).inputValue(),initial)
   await edit(id,value)
   const data=await roundTrip()
   assert.equal(data[part][key],value)
   if(k===8){assert.equal(data.pin.dx,.16);assert.equal(data.pin.gap,.12)}
   await panel('mesh')
   const mesh=require('../../src/io/msh').readMSH((await download('gmsh','msh')).toString())
   assert.equal(mesh.H.length,ncells)
   assert.equal(Object.keys(mesh.surfaces).length,6)
   assert(Math.abs(Math.max(...mesh.X.map(v=>v[0]))-(k===8?value+41:value))<1e-8)
  }
  await loadCase(10)
  await panel('bc')
  await loc('hole1').uncheck()
  await solved()
  assert.match(await read('ledger'),/Hole \+Z · released/)
  await panel('stress')
  await loc('stressOutput').selectOption('s1')
  assert.match(await read('detailsTitle'),/Principal/)
  await loc('recovery').selectOption('raw')
  assert.match(await read('extents'),/largest magnitude/i)
  await loc('stressOutput').selectOption('vm')
  await loc('recovery').selectOption('avg')
  await loadCase(7)
  await panel('force')
  await edit('bearingAngle',90)
  assert.match(await map(),/Bearing load 1.*Faces.*Fx 0 N\s+Fy 9600 N/s)
  assert.equal(await tile.count(),64)
  assert.equal((await roundTrip()).loads[0].angle,90)
  await loadCase(11)
  await panel('bc')
  await edit('mount0',2500)
  assert.equal((await roundTrip()).mount[0],2500)
  console.log('Driven pin, bearing, bushing, pressure map, part edits and Gmsh meshes passed')

  await loadCase(6)
  assert(!(await page.locator('[data-dock=bore]').isVisible()))
  await solved()
  // Exercise a real projected pick at the center of the link, not just the region list.
  const pickWeb=async(clickNow)=>{
   const box=await loc('ink').boundingBox(), x=box.x+box.width*.53,y=box.y+box.height*.5
   await page.mouse.move(x,y)
   if(clickNow)await page.mouse.click(x,y)
  }
  await loc('orient').selectOption('top')
  await pickWeb(true)
  assert.equal(await page.locator('#probed tr').count(),9)
  await page.locator('[data-dock=probed]').click()
  const image=await download('image','png')
  assert.equal(image.toString('ascii',1,4),'PNG')
  assert(image.length>12000)
  await panel('force')
  await pickWeb(false)
  await loc('sceneCaption').waitFor({state:'visible'})
  assert.match(await read('sceneCaption'),/Top/)
  await pickWeb(true)
  assert.equal(await loc('side').inputValue(),'5')
  await click('undo')
  assert.equal(await loc('side').inputValue(),'1')
  await click('v_iso')
  assert.equal(await loc('val').inputValue(),'9600')
  await loc('val').fill('4800')
  await loc('val').press('Tab')
  await solved()
  const json=await download('save','json')
  const edited=JSON.parse(json)
  assert(edited.link)
  assert.equal(edited.loads[0].val,4800)
  await click('undo')
  await panel('force')
  assert.equal(await loc('val').inputValue(),'9600')
  for(const k of [0,1,2,3]){
   await loadCase(k)
   await solved()
   assert.equal(await loc('arch').inputValue(),k===0?'1':'0')
  }
  await loadCase(1)
  await panel('mesh')
  assert.match(await read('measure'), /Min. scaled Jacobian1Element/)
  await loadCase(4)
  assert.match(await read('status'),/Solve blocked/i)
  for(const id of ['field','refine','native','vtk'])assert(await loc(id).isDisabled(),id)
  await click('repair')
  await solved()

  await openCase(json,'2')
  await click('refine')
  assert(await loc('refinement').isVisible())
  await page.locator('#refinement:not([aria-busy]) tbody tr').first().waitFor({timeout:30000})
  const sizes=await page.locator('#refinement tbody tr td:first-child').allTextContents()
  assert.deepEqual(sizes.map(Number),[320,768,1344])
  console.log('Static cases, load edit, undo, repair, JSON round trip and refinement passed')

  // Read both actual downloads. Check their mesh counts and the applied load.
  const rows=(await download('native','gfem')).toString().trim().split(/\r?\n/)
  const [tag,nodes,cells]=rows[0].split(' ')
  assert.equal(tag,'GFEM1')
  assert.equal(+cells,768)
  assert.equal(rows.length,1+4*nodes+Number(cells))
  let fx=0
  for(let i=1+Number(nodes)+Number(cells);i<rows.length;i+=3)
   fx+=Number(rows[i].split(' ')[2])
  assert(Math.abs(fx-4800)<1e-6)
  const vtu=(await download('vtk','vtu')).toString()
  const fields=await page.evaluate(xml=>{
   const doc=new DOMParser().parseFromString(xml,'application/xml')
   if(doc.querySelector('parsererror'))throw Error('Invalid VTU XML')
   const piece=doc.querySelector('Piece')
   const values=key=>doc.querySelector('DataArray[Name="'+key+'"]').textContent.trim().split(/\s+/).map(Number)
   const sumX=key=>values(key).reduce((s,v,i)=>i%3===0?s+v:s,0)
   return {
    nodes:piece.getAttribute('NumberOfPoints'),cells:piece.getAttribute('NumberOfCells'),
    applied:sumX('applied_N'),reaction:sumX('reaction_N'),
    stresses:values('sigma_xx_gp_MPa').length,peak:Math.max(...values('vm_max_gp_MPa'))
   }
  },vtu)
  assert.equal(fields.nodes,nodes)
  assert.equal(fields.cells,cells)
  assert.equal(fields.stresses,8*cells)
  assert(Math.abs(fields.applied-4800)<1e-6 && Math.abs(fields.reaction+4800)<1e-5)
  assert(fields.peak>43 && fields.peak<45)
  console.log('Native loads, VTU stress samples and reactions passed')

  await moduleTab('import')
  await click('miSolve')
  assert.match(await read('miStatus'),/Solved/)
  assert(await loc('miNative').isEnabled())
  assert.equal(await loc('miDisplay').inputValue(),'vm')
  assert(await loc('miLegend').isVisible())
  await loc('miDisplay').selectOption('u')
  assert.match(await read('miLegend'),/mm/)
  await loc('miE').fill('100000')
  assert.equal(await loc('miDisplay').inputValue(),'setup')
  assert(await loc('miVTU').isDisabled())
  await moduleTab('motion')
  await loc('motStop').check()
  await click('motSolve')
  assert(parseFloat(await read('motPeak'))>0)
  await moduleTab('heat')
  assert(Number.isFinite(parseFloat(await read('htLength'))))
  await moduleTab('coupon')
  assert.match(await read('cpCheck'),/passed/)
  await moduleTab('points')
  for(let index=0;index<3;index++){
   await loc('ptModel').selectOption({index})
   assert.equal((await read('ptError')).trim(),'')
   assert(Number.isFinite(parseFloat(await read('ptValue'))))
  }
  await moduleTab('cycle')
  assert.match(await read('cyResult'),/MPa/)
  await moduleTab('lab')
  await solved()
  assert.equal(await loc('arch').inputValue(),'2')
  assert.deepEqual(errors,[])
  console.log('All seven modules passed')
 }finally{
  if(errors.length)console.error(errors)
  await browser.close()
 }
}
run().catch(err=>{console.error(err);process.exitCode=1})
