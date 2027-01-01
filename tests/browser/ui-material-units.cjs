'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:850}})
  page.setDefaultTimeout(7000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await page.click('#ribbon [data-tab=mat]')
  await page.click('[data-catalog=lab]')
  await page.click('#mcLocal summary')
  await page.click('#mcNew')
  const card=key=>page.locator('#mcForm [name='+key+']')
  for(const [k,v] of Object.entries({name:'Unit check',source:'Fixture',E:'200 GPa',nu:'.3',rho:'7.85 g/cm3',k:'0.04 W/(mm*K)',cp:'0.45 kJ/(kg*K)',alpha:'12'}))
   await card(k).fill(v)
  assert.equal(await page.innerText('#mcUnitE'),'= 200000 MPa')
  assert.equal(await page.innerText('#mcUnitrho'),'= 7850 kg/m³')
  await card('E').fill('200 N')
  await page.click('#mcForm [type=submit]')
  assert.match(await page.innerText('#mcError'),/Unknown unit/)
  await card('E').fill('200 GPa')
  await page.click('#mcForm [type=submit]')
  await page.waitForSelector('#mcCreate',{state:'hidden'})
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('gfem-materials-1')))
  assert.equal(saved.length,1)
  assert.deepEqual(saved[0].props,{E:200000,nu:.3,rho:7.85e-9,k:40,cp:450,alpha:12})
  await page.click('#mcNew')
  assert.match(await page.innerText('#mcUnitrho'),/g\/cm³/)
  await page.click('#mcCancel')
  await page.click('#mcClose')
  await page.click('[data-page=elements]')
  const field=id=>page.locator('#elpropslist input[aria-describedby=elUnit'+id+']')
  const props=async()=>JSON.parse(await page.inputValue('#elsource')).props
  await openModel(page,'Beam2','elements')
  const before=await props()
  await field('E').fill('2 kg')
  await field('E').press('Tab')
  assert.deepEqual(await props(),before)
  assert.match(await page.innerText('#elUnitE'),/Kept/)
  for(const [type,key,input,value] of [
   ['Beam2','E','199 GPa',199000],['Beam2','width','2 in',50.8],['Beam2','height','3 cm',30],
   ['Shell3','thickness','1 in',25.4],['Truss2','area','2 cm^2',200],['Spring2','k','2 kN/mm',2000]
  ]){
   if(await page.inputValue('#eltype')!==type)await openModel(page,type,'elements')
   await field(key).fill(input)
   assert.match(await page.innerText('#elUnit'+key),/^= /)
   await field(key).press('Enter')
   assert.equal((await props())[key],value)
   assert.equal(await field(key).inputValue(),String(value))
  }
  assert.deepEqual(errors,[])
  console.log('Personal material and Elements quantity inputs passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
