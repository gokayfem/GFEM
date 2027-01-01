'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {mkdirSync}=require('node:fs')

async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
 const directory=process.env.GFEM_PREVIEW_DIR
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 page.setDefaultTimeout(5000)
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 const shot=async label=>{
  if(!directory)return
  mkdirSync(directory,{recursive:true})
  await page.screenshot({path:join(directory,label+'.png')})
 }
 const strip='#pages button,#titlebar button'
 const boxes=selector=>page.locator(selector).evaluateAll(nodes=>nodes.map(node=>{
  const {x,y,width,height}=node.getBoundingClientRect()
  return [node.textContent.trim(),x,y,width,height]
 }))
 const tab=id=>page.locator('#pages [data-page='+id+']')
 async function checkSwitch(selector,button){
  const before=await boxes(selector)
  await button.click()
  await settle()
  assert.deepEqual(await boxes(selector),before)
 }
 // Measure the rendered surface itself, including the bottom and right edges.
 async function geometry(id){
  return page.locator('main>#'+id).evaluate(section=>{
   const find=q=>section.querySelector(q).getBoundingClientRect()
   const commands=find('#ribbon,#pjCommands,#elbar,.sp-bar,.sTools')
   const sidebar=find('#outline,#pjwork aside,#elsettings,.sp-main aside,.sSettings')
   const scene=find('canvas.primaryView,.primaryView canvas')
   return [commands.top,commands.height,sidebar.x,sidebar.width,sidebar.y,sidebar.height,scene.x,scene.y,scene.width,scene.height].map(n=>Math.round(n))
  })
 }
 async function allViews(modules,width){
  const results={}
  const fields={}
  for(const id of modules){
   await tab(id).evaluate(b=>b.click())
   await settle()
   if(id==='geometry'){
    // The geometry editor stacks its inspector below the canvas on narrow screens.
    const canvas=await page.locator('#geoCanvas').boundingBox()
    const inspector=await page.locator('#geometry .gg-inspector').boundingBox()
    assert.ok(canvas.width>180&&canvas.height>100)
    const divider=await page.locator('#geometry .sDivider').boundingBox()
    if(!results.lab[3]){
     assert.equal(inspector,null)
     assert.equal(divider,null)
    }else if(width<=760){
     assert.equal(divider,null)
     assert.ok(canvas.y+canvas.height<=inspector.y+1)
    }else{
     assert.deepEqual([inspector.x,inspector.width,inspector.y,inspector.height,canvas.x,canvas.y].map(Math.round),results.lab.slice(2,8))
     assert.equal(divider.x,inspector.x+inspector.width)
     assert.equal(divider.x+divider.width,canvas.x)
    }
    assert.ok(canvas.x>=0&&canvas.y>=0&&canvas.x+canvas.width<=width+1&&canvas.y+canvas.height<=page.viewportSize().height+1)
    if(width===1440)await shot('layout-geometry')
    continue
   }
   results[id]=await geometry(id)
   assert.ok(results[id][8]>180&&results[id][9]>100,id+' drawing surface has area')
   if(width>760&&results[id][3]){
    const field=({fluids:'flRes',remesh:'rmlength',import:'miE',heat:'htK',cycle:'cyE',coupon:'cpE'})[id]
    if(field)fields[id]=await page.locator('#'+field).evaluate(el=>{
     const {x,width,height}=el.getBoundingClientRect()
     return [x,width,height].map(Math.round)
    })
   }
   if(directory&&width===1440&&results[id][3]===346&&results[id][9]>500)await shot('layout-'+id)
  }
  console.log('Workspace positions at '+width,JSON.stringify(results))
  console.log('Property fields',JSON.stringify(fields))
  for(const [id,coords] of Object.entries(results)){
   assert.deepEqual(coords,results.lab,id+' workspace at '+width)
  }
  for(const field of Object.values(fields))assert.deepEqual(field,fields.fluids)
 }
 try{
  await page.goto(pathToFileURL(join(__dirname,'../../dist/GFEM.html')).href)
  await page.evaluate(()=>document.fonts.ready)
  await settle()
  assert(await page.evaluate(()=>[...document.fonts].some(f=>f.family.includes('Source Sans 3')&&f.status==='loaded')))
  await shot('navigation-desktop')
  const modules=await page.locator('#pages button').evaluateAll(items=>items.map(item=>item.dataset.page))
  for(const id of modules){
   console.log('Checking '+id)
   await checkSwitch(strip,tab(id))
   assert.equal(await page.locator('#pages [aria-current=page]').getAttribute('data-page'),id)
   assert(await page.locator('main>#'+id).isVisible())
   const active=page.locator('main>#'+id)
   assert.equal(await active.locator(':is(#example,#pjexample,#eltype,#flPreset,#rmexample):visible').count(),0,id)
   assert.equal(await active.locator('button:visible').filter({hasText:/^(Add example|Load sample|Get sample .msh|Studio bird|Radial engine|Generate cantilever|Generate lattice)$/i}).count(),0,id)
   if(id==='elements'){
    await shot('navigation-elements')
    for(const button of await page.locator('#elsettings [data-model]').all())
     await checkSwitch('#elsettings [data-model]',button)
   }
   if(id==='project'){
    await shot('navigation-project')
    await checkSwitch('#pjtabs button',page.locator('#pjresults'))
    await checkSwitch('#pjtabs button',page.locator('#pjdetails'))
   }
  }
  await page.locator('#examplesOpen').click()
  await checkSwitch(strip,tab('lab'))
  for(const width of [1440,1150,940,760,390]){
   await page.setViewportSize({width,height:760})
   await settle()
   console.log('Checking width '+width)
   await shot('navigation-'+width)
   assert(await page.evaluate(()=>{
    const bar=document.querySelector('#titlebar')
    return bar.scrollWidth<=bar.clientWidth+1
   }),'titlebar overflow at '+width)
   await checkSwitch(strip,tab('project'))
   await checkSwitch(strip,tab('lab'))
   if(width>1150){
    assert(await page.locator('#pageScroll').isHidden())
    continue
   }
   assert(await page.locator('#pageScroll').isVisible())
   const partial=await page.evaluate(()=>{
    const strip=document.querySelector('#pages').getBoundingClientRect()
    for(const button of document.querySelectorAll('#pages button')){
     const rect=button.getBoundingClientRect()
     if(rect.left<strip.right-3&&rect.right>strip.right)
      return [strip.right-3,rect.top+rect.height/2,button.dataset.page]
    }
   })
   if(partial){
    const before=await boxes(strip)
    await page.mouse.click(partial[0],partial[1])
    await settle()
    assert.equal(await tab(partial[2]).getAttribute('aria-current'),'page')
    assert.deepEqual(await boxes(strip),before)
   }
   await page.locator('#pageScroll button').last().click()
   await settle()
   assert(await page.evaluate(()=>document.querySelector('#pages').scrollLeft>0))
   await page.locator('#pageScroll button').first().click()
   await settle()
   await tab('lab').press('End')
   await page.keyboard.press('Enter')
   await settle()
   assert.equal(await tab('cycle').getAttribute('aria-current'),'page')
   assert(await page.evaluate(()=>{
    const strip=document.querySelector('#pages')
    return strip.scrollLeft>0&&strip.lastElementChild.getBoundingClientRect().right<=strip.getBoundingClientRect().right+1
   }))
   await checkSwitch(strip,tab('points'))
   await tab('points').press('Home')
   await page.keyboard.press('Enter')
   await settle()
   assert.equal(await tab('lab').getAttribute('aria-current'),'page')
   assert.equal(await page.locator('#pages').evaluate(el=>el.scrollLeft),0)
  }
  for(const width of [1440,940,390]){
   await page.setViewportSize({width,height:900})
   await allViews(modules,width)
   if(width===1440){
    await tab('lab').click()
    const before=await geometry('lab')
    await page.locator('#hsplit').press('ArrowRight')
    assert.equal((await geometry('lab'))[3],before[3]+12)
    await allViews(modules,width)
    await tab('geometry').click()
    const divider=page.locator('#geometry .sDivider')
    const rect=await divider.boundingBox()
    await page.mouse.move(rect.x+3,rect.y+30)
    await page.mouse.down()
    await page.mouse.move(rect.x+63,rect.y+30,{steps:4})
    await page.mouse.up()
    await settle()
    const resized=(await page.locator('#geometry-settings').boundingBox()).width
    assert.equal(Math.round(resized),before[3]+72)
    await tab('project').click()
    assert.equal((await geometry('project'))[3],Math.round(resized))
    await page.locator('#pjwidth').press('ArrowLeft')
    await tab('geometry').click()
    assert.equal(Math.round((await divider.boundingBox()).x),before[3]+62)
    await divider.press('Home')
    await tab('lab').click()
    assert.equal((await geometry('lab'))[3],295)
    await page.locator('#hsplit').dblclick()
    const splitY=id=>page.locator('#'+id).evaluate(el=>el.getBoundingClientRect().top)
    await page.locator('#vsplit').press('ArrowDown')
    const y=await splitY('vsplit')
    await tab('project').click()
    assert(Math.abs(await splitY('pjheight')-y)<1,'Outline split moved')
    await page.locator('#pjheight').press('Enter')
    await tab('lab').click()
    const grip=await page.locator('#lab .resultGrip').boundingBox()
    await page.mouse.move(grip.x+20,grip.y+3)
    await page.mouse.down()
    await page.mouse.move(grip.x+20,grip.y-177,{steps:5})
    await page.mouse.up()
    await settle()
    assert.equal((await geometry('lab'))[9],before[9]-180)
    await allViews(modules,width)
    await page.locator('#cycle .resultGrip').press('Home')
    await tab('lab').click()
    await page.locator('#lab .resultToggle').click()
    await allViews(modules,width)
    await page.locator('#cycle .resultToggle').click()
    await page.locator('#cycle .expandView').click()
    await allViews(modules,width)
    await page.keyboard.press('Escape')
   }
  }
  assert.deepEqual(errors,[])
 }catch(e){
  await shot('navigation-error')
  throw e
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
