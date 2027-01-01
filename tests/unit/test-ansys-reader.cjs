'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const units=(name,power=1)=>`<Unit power="${power}"><Name>${name}</Name></Unit>`
const definitions=[["Young's Modulus",units('GPa')],["Poisson's Ratio",''],['Density',units('kg')+units('m',-3)],['Temperature',units('C')]]
const metadata=definitions.map(([name,u],i)=>`<ParameterDetails id="pa${i}"><Name>${name}</Name>${u?'<Units>'+u+'</Units>':'<Unitless/>'}</ParameterDetails>`).join('')
const param=(i,n)=>`<ParameterValue parameter="pa${i}" format="float"><Data>${n}</Data></ParameterValue>`
const material=name=>`<Material><BulkDetails><Name>${name}</Name>
 <PropertyData property="p0"><Qualifier name="Behavior">Isotropic</Qualifier>
 ${param(0,200)}${param(1,.3)}${param(3,22)}</PropertyData>
 <PropertyData property="p1">${param(2,7850)}${param(3,22)}</PropertyData>
 <PropertyData property="p2"><Data>700</Data></PropertyData>
</BulkDetails></Material>`
const sample=`<EngineeringData><Materials><MatML_Doc>${material('Steel')}${material('Example')}
<Metadata>${metadata}
 <PropertyDetails id="p0"><Name>Elasticity</Name></PropertyDetails>
 <PropertyDetails id="p1"><Name>Density</Name></PropertyDetails>
 <PropertyDetails id="p2"><Name>Tensile Yield Strength</Name></PropertyDetails>
</Metadata></MatML_Doc></Materials></EngineeringData>`
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel})
 try{
  const page=await browser.newPage()
  const requests=[]
  await page.route('**/*',route=>{requests.push(route.request().url());return route.abort()})
  await page.addScriptTag({path:join(__dirname,'../../src/io/ansys-reader.js')})
  const read=xml=>page.evaluate(s=>readAnsysCards(s,'material.xml'),xml)
  const cards=await read(sample)
  assert.deepEqual(cards.map(c=>c.name),['Steel','Example'])
  assert.equal(cards[0].origin,'Personal')
  assert.equal(cards[0].source,'material.xml')
  assert.match(cards[0].note,/22 C/)
  assert.match(cards[0].note,/excluded/)
  assert.deepEqual(cards[0].props,{E:200000,nu:.3,rho:7.85e-9})
  const mm=sample.replace('GPa','MPa').replace('kg','tonne').replace('>m<','>mm<').replaceAll('7850','7.85e-9')
  assert.deepEqual((await read(mm))[0].props,{E:200,nu:.3,rho:7.85e-9})
  const bad=(from,to,error)=>assert.rejects(read(sample.replace(from,to)),error)
  await bad('Isotropic','Orthotropic',/isotropic/)
  await bad('GPa','psi',/units/)
  await bad('<Unitless/>','',/unitless/)
  await bad(units('kg'),' ',/units/)
  await bad('7850','7850,7800',/constant/)
  await bad('7850','-1',/positive/)
  await bad('0.3','0.5',/Poisson/)
  await bad('>22<','>21<',/temperature/)
  await bad('Temperature','Field A',/dependency/)
  await bad('Example','STEEL',/Duplicate/)
  await bad('id="pa1"','id="pa0"',/duplicate/)
  await bad('parameter="pa1"','parameter="missing"',/reference/)
  await bad(param(0,200),'',/Missing/)
  await bad('</Metadata>','',/Malformed/)
  await assert.rejects(read('<!DOCTYPE x [<!ENTITY a SYSTEM "https://example.invalid/data">]>'+sample),/DTDs/)
  assert.deepEqual(requests,[])
  // Optional public fixture checks. The reader itself uses no networking.
  if(process.env.ANSYS_PUBLIC_SAMPLES){
   const base='https://raw.githubusercontent.com/ansys/example-data/f23145746df5a2711d5144bdcecf2bdca01bcdf4/'
   const load=async path=>{
    const r=await fetch(base+path,{signal:AbortSignal.timeout(15000)})
    assert(r.ok,path)
    return read(await r.text())
   }
   const [steel]=await load('result_files/engineeringData/MatML.xml')
   assert.deepEqual(steel.props,{E:200000,nu:.3,rho:7.85e-9})
   const [copper]=await load('pymechanical/00_basic/example_09_mat_copper_alloy.xml')
   assert.deepEqual(copper.props,{E:110000,nu:.34,rho:8.3e-9})
   await assert.rejects(load('pymechanical/embedding/example_10_td_055_Rotor_Blade_Mat_File.xml'),/constant/)
   await assert.rejects(load('pymechanical/00_basic/example_08_Taylor_Bar_Mat.xml'),/units/)
   console.log('Public steel, copper alloy, temperature table and missing-unit samples passed.')
  }
  console.log('Ansys XML extraction, unit conversion and rejection checks passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
