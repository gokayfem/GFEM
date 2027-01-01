'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const impact=require('../../examples/impact.json')
const beam={name:'Unloaded beam',nodes:[[0,0,0],[100,0,0]],elements:[{type:'Beam2',nodes:[0,1]}],props:{E:2e5},
 supports:[{nodes:[0],values:[0,0,0,0,0,0]}],loads:[{kind:'nodal',nodes:[1],vector:[0,-1000,0]}],steps:{factors:[1,0]}}
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[]
  page.setDefaultTimeout(30000)
  page.on('pageerror',e=>errors.push(e.stack))
  page.on('dialog',d=>d.accept())
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const q=id=>page.locator('#pj'+id)
  const value=async label=>Number(await q('panel').locator('.pjrow').filter({hasText:label}).locator('span').last().innerText())
  const solve=async(model,status)=>{
   await q('file').setInputFiles({name:'case.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))})
   await page.waitForFunction(name=>document.getElementById('pjtasks').textContent.includes(name),model.name)
   await q('run').click()
   await q('status').filter({hasText:status}).waitFor()
  }
  await page.locator('[data-page=project]').click()
  await solve(beam,'Computed')
  assert.equal(await value('Peak translation · mm'),2)
  await solve({...impact,name:'Fine impact'},'Computed')
  assert(await value('Relative energy residual')<.01)
  assert.doesNotMatch(await q('panel').innerText(),/Reduce the time step/)
  await solve({...impact,name:'Coarse impact',transient:{...impact.transient,dt:.07,factors:Array(10).fill(0)}},'Reduce the time step')
  assert(await value('Relative energy residual')>.3)
  assert.match(await q('panel').innerText(),/Energy residual reaches .*Reduce the time step/)

  await page.evaluate(m=>checkElements(()=>m),{...beam,mode:'axisym',props:{E:2e5,area:5000},loads:[{...beam.loads[0],nodes:[1,1]}]})
  const list=page.locator('#modelCheck .ck-issues')
  await list.waitFor()
  const text=await list.innerText()
  for(const re of [/model\.props\.area has no effect on Beam2/,/no element is planar/,/repeats node 2/])assert.match(text,re)
  assert.deepEqual(errors,[])
  console.log('Project peak translation, energy warning and Model Check input warnings passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
