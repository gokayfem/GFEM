'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {text}=require('node:stream/consumers')
const assert=require('node:assert/strict')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1540,height:960}}),errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.click('#pages [data-page=project]')
  const pj=k=>page.locator('#pj'+k)
  const field=label=>pj('panel').getByLabel(label,{exact:true})
  const add=async key=>{
   await openModel(page,key,'project')
  }
  const set=async(label,suffix,expected)=>{
   await field(label).fill(suffix)
   await field(label).press('Enter')
   const actual=Number(await field(label).inputValue())
   assert.ok(Math.abs(actual-expected)<1e-12*Math.max(Math.abs(expected),1e-12),label+' got '+actual)
  }
  const saved=async()=>{
   const [f]=await Promise.all([page.waitForEvent('download'),pj('save').click()])
   return JSON.parse(await text(await f.createReadStream()))
  }
  await pj('new').click()
  await add('thermal')
  await pj('Units').selectOption('us')
  await set('Time step · s','1250 ms',1.25)
  await set('Initial · °C','77 °F',25)
  await set('Reference · °C','283.15 K',10)
  await set('Conductivity · W/m/K','0.18 W/(mm·K)',180)
  await set('Specific heat · J/kg/K','0.85 kJ/(kg·K)',850)
  assert.equal(await field('Steps').getAttribute('type'),'number')
  assert.equal(await field('Expansion · ppm/K').getAttribute('type'),'number')
  const original=await saved()
  const {dt,initial,reference,k,cp}=original.studies[0].options
  assert.deepEqual([dt,initial,reference,k,cp],[1.25,25,10,180,850])
  for(const value of ['0','1 N','1e999 s','1e-999 s','1,25 s','']){
   await set('Time step · s',value,1.25)
   assert.match(await pj('status').innerText(),/Kept 1.25 s/)
  }
  await set('Initial · °C','-1 K',25)
  assert.match(await pj('status').innerText(),/absolute zero/)
  assert.deepEqual(await saved(),original)
  await pj('run').click()
  await pj('cancel').waitFor({state:'hidden'})
  assert.match(await pj('status').innerText(),/^Computed/)
  await add('fsi')
  await set('Length · mm','0.25 m',250)
  await set('Density · t/mm³','950 kg/m³',9.5e-10)
  await set('Sound speed · mm/s','1500 m/s',1500000)
  await set('Pressure · MPa','-20 kPa',-.02)
  await add('harmonic')
  await set('End · Hz','3 kHz',3000)
  await add('impact')
  await set('Duration · s','0.3 ms',.0003)
  await add('structural')
  await pj('origin').click()
  await pj('OriginX').fill('1 in')
  await pj('OriginY').fill('0.2 m')
  await pj('OriginZ').fill('1 s')
  await pj('confirm').click()
  assert.match(await pj('DialogError').innerText(),/Unknown unit/)
  await pj('OriginZ').fill('-4 mm')
  await pj('confirm').click()
  await pj('dialog').waitFor({state:'detached'})
  assert.deepEqual((await saved()).studies.at(-1).options.origin,[25.4,200,-4])
  assert.deepEqual(errors,[])
  console.log('Study suffixes passed for heat, FSI, harmonic, impact, moment origin, invalid edits and saved canonical values.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
