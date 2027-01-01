'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {text}=require('node:stream/consumers')

const inp='*Material, name=INP steel\n*Elastic\n210000,.3\n*Density\n7.85e-9'
const xml=`<EngineeringData><Materials><MatML_Doc>
<Material><BulkDetails><Name>XML alloy</Name>
<PropertyData property="a"><Qualifier name="Behavior">Isotropic</Qualifier>
<ParameterValue parameter="e"><Data>69</Data></ParameterValue>
<ParameterValue parameter="n"><Data>0.33</Data></ParameterValue></PropertyData>
<PropertyData property="b"><ParameterValue parameter="d"><Data>2700</Data></ParameterValue></PropertyData>
</BulkDetails></Material>
<Metadata><PropertyDetails id="a"><Name>Elasticity</Name></PropertyDetails>
<PropertyDetails id="b"><Name>Density</Name></PropertyDetails>
<ParameterDetails id="e"><Name>Young's Modulus</Name><Units><Unit><Name>GPa</Name></Unit></Units></ParameterDetails>
<ParameterDetails id="n"><Name>Poisson's Ratio</Name><Unitless/></ParameterDetails>
<ParameterDetails id="d"><Name>Density</Name><Units><Unit><Name>kg</Name></Unit><Unit power="-3"><Name>m</Name></Unit></Units></ParameterDetails>
</Metadata></MatML_Doc></Materials></EngineeringData>`
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  const mc=id=>page.locator('#mc'+id)
  const open=async()=>{
   await page.locator('[data-catalog=lab]').click()
   await mc('Local').locator('summary').click()
  }
  const save=async()=>{
   const [file]=await Promise.all([page.waitForEvent('download'),mc('Export').click()])
   assert.equal(file.suggestedFilename(),'gfem-materials.json')
   return JSON.parse(await text(await file.createReadStream()))
  }
  async function upload(format,name,data,valid=true){
   await mc('Format').selectOption(format)
   const [chooser]=await Promise.all([page.waitForEvent('filechooser'),mc('Browse').click()])
   await chooser.setFiles({name,mimeType:'text/plain',buffer:Buffer.from(data)})
   await page.waitForFunction(()=>document.querySelector('#mcFile').files.length===0)
   const info=await mc('Info').innerText()
   assert.equal(info.startsWith('Import failed.'),!valid,info)
  }
  const mat=page.locator('#ribbon [data-tab=mat]')
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  await mat.click()
  await open()
  await mc('New').click()
  const manual={name:'Private grade',source:'Lab batch 31',note:'Condition A',E:123000,nu:.26,rho:4440,alpha:8}
  for(const [key,v] of Object.entries(manual))await mc('Form').locator('[name='+key+']').fill(String(v))
  await mc('Form').locator('[type=submit]').click()
  assert.match(await mc('Info').innerText(),/Saved locally/)
  const initial=await save()
  assert.equal(initial.length,1)
  assert.deepEqual(initial[0].props,{E:123000,nu:.26,rho:4.44e-9,alpha:8})
  await page.reload()
  await mat.click()
  const editor=page.locator('#E'),original=await editor.inputValue()
  await open()
  await mc('Origin').selectOption('Personal')
  assert.match(await mc('Detail').innerText(),/Lab batch 31/)
  assert.deepEqual(await save(),initial)
  await mc('Apply').click()
  assert.equal(await editor.inputValue(),'123')
  assert.equal(await page.inputValue('#rho'),'4440')
  assert.match(await page.innerText('#mainCard'),/Private grade/)
  await page.click('#undo')
  assert.equal(await editor.inputValue(),original)
  assert.doesNotMatch(await page.innerText('#mainCard'),/Private grade/)
  await open()
  await upload('csv','test.csv','name,source,E_MPa,nu,rho_kg_m3\nSteel,article,211000,0.3,7850')
  await upload('mm','steel.inp',inp)
  await upload('ansys','alloy.xml',xml)
  const raw={name:'Grade <b id="untrusted">literal</b>',origin:'Fake',source:'https://example.org/grade',props:{E:50000,rho:2e-9,nu:.25}}
  await upload('json','grade.json',JSON.stringify([raw]))
  assert.equal(await mc('Detail').locator('h3').textContent(),raw.name)
  assert.equal(await page.locator('#untrusted').count(),0)
  const link=mc('Detail').locator('a')
  assert.equal(await link.getAttribute('href'),raw.source)
  assert.match(await link.getAttribute('rel'),/noopener/)
  const expected=await save()
  assert.equal(expected.length,5)
  assert(expected.every(c=>c.origin==='Personal'))
  assert.deepEqual(expected.find(c=>c.source==='steel.inp').props,{E:210000,nu:.3,rho:7.85e-9})
  assert.deepEqual(expected.find(c=>c.source==='alloy.xml').props,{E:69000,nu:.33,rho:2.7e-9})
  for(const [format,name,data] of [
   ['mm','steel.inp',inp+'\n*Plastic\n100,0'],
   ['ansys','alloy.xml',xml.replace('GPa','unknown')],
   ['json','grade.json',JSON.stringify([raw,{...raw,props:{...raw.props,nu:.7}}])],
   ['csv','bad.csv','name,source,E_GPa,nu,rho_kg_m3\nSteel,test,200,.3,7850'],
   ['json','grade.json','[invalid']
  ]){
   await upload(format,name,data,false)
   assert.deepEqual(await save(),expected)
   assert.equal(await mc('Rows').locator('tr').count(),5)
  }
  await mc('Remove').click()
  await page.keyboard.press('Escape')
  assert.deepEqual(await save(),expected)
  await mc('Remove').click()
  await mc('ConfirmDelete').click()
  assert.deepEqual(await save(),expected.filter(c=>c.name!==raw.name))
  await page.reload()
  await mat.click()
  await open()
  assert.deepEqual(await save(),expected.filter(c=>c.name!==raw.name))
  assert.deepEqual(errors,[])
  console.log('Personal library creation, reload, apply, undo, Abaqus, Ansys, CSV, JSON, rejection, literal markup, source, export and deletion passed.')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
