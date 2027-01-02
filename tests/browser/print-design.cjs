'use strict'
const assert=require('node:assert/strict')
const {buffer}=require('node:stream/consumers')

module.exports=async function(page,shot){
 const id=name=>page.locator('#pr'+name)
 const tab=name=>page.locator('#printing [data-pr='+name+']').click()
 const checked=()=>page.locator('#prView:enabled').waitFor()
 const study=id('Study'),design=id('Design')

 await id('Source').selectOption('lab')
 await id('Use').click()
 await checked()
 await tab('Study')
 assert.match(await study.textContent(),/peak utilization/)
 await study.getByRole('button',{name:'Run thermal screen'}).click()
 assert.match(await study.textContent(),/Bottom [\d.]+ °C · Top [\d.]+ °C · Free contraction [\d.]+ mm · Bow [\d.]+ mm/)

 const pending=page.waitForEvent('download')
 await study.getByRole('button',{name:'Download material JSON'}).click()
 const download=await pending
 assert.equal(download.suggestedFilename(),'printed-material.json')
 const bytes=await buffer(await download.createReadStream())
 assert.deepEqual(JSON.parse(bytes.toString()),{
  orthotropic:[2500,2500,1500,.32,.25,.25,2500/(2*1.32),650,650,1,0,0,0,1,0,0,0,1]
 })

 // A separate Elements copy receives the stiffness, leaving the active lug untouched.
 await page.locator('[data-page=elements]').click()
 await page.locator('[data-page=printing]').click()
 await tab('Study')
 const file=page.waitForEvent('download')
 await study.getByRole('button',{name:'Download Elements copy'}).click()
 const copy=JSON.parse((await buffer(await (await file).createReadStream())).toString())
 assert.equal(copy.materials['Printed solid'].orthotropic.length,18)
 assert.equal(copy.elements[0].material,'Printed solid')
 assert.equal(await page.evaluate(()=>projectEditor.take().materials.Steel.E),210000)
 async function generate(button,name){
  await design.getByRole('button',{name:button}).click()
  await id('Name').filter({hasText:name}).waitFor({timeout:31000})
  await checked()
  assert.equal(await id('3MF').isEnabled(),true,await id('Issues').textContent())
 }
 await tab('Design')
 await design.locator('select').selectOption('lattice')
 const weighted=design.getByRole('checkbox',{name:'Use source stress'})
 await weighted.check()
 await generate('Generate part','Stress-weighted lattice')
 assert.equal(await id('Size').textContent(),'65 × 33 × 3 mm')
 await shot('lattice')

 await tab('Design')
 assert(await weighted.isDisabled())
 assert.equal(await weighted.isChecked(),false)
 await design.locator('select').selectOption('topology')
 const fine=design.getByLabel('Fine grid'),pitch=design.getByLabel('Cell size')
 assert.equal(await fine.isChecked(),true)
 await fine.uncheck()
 assert.equal(Number(await pitch.inputValue()),6)
 await fine.check()
 assert.ok(Math.abs(Number(await pitch.inputValue())*18-60)<1e-8)
 await generate('Generate part','SIMP surface')
 assert.match(await id('Issues').textContent(),/Interpolated surface/)
 assert.equal(await id('View').inputValue(),'solid')
 assert.equal(await id('Size').textContent(),'60 × 30 × 30 mm')
 assert.match(await id('Issues').textContent(),/Normalized compliance/)
 await shot('topology')
}
