'use strict'
const openModel=require('./open-model.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1580,height:1040}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack||e.message))
  page.setDefaultTimeout(15000)
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const click=id=>page.locator('#'+id).click()
  const select=(id,v)=>page.locator('#'+id).selectOption(v)
  const capture=(tab='project')=>page.evaluate(tab=>{
   const s=tab==='project'?GFEMSources.project():GFEMSources.elements()
   const {frames,frame,field,unit,lo,hi,factor,closed,bounds}=s
   const slider=document.querySelector(tab==='project'?'#pjtime':'#elhistory input')
   const before=slider.value
   const a=s.get(0),b=s.get(frames-1)
   const data=b.triangles||b.lines||b.points
   const valid=data instanceof Float32Array&&data.every((x,i)=>Number.isFinite(x)&&(i%8!==6||x===-1||x>=0&&x<=1))
   return {frames,frame,field,unit,lo,hi,factor,closed,bounds,valid,changed:data.some((x,i)=>x!==(a.triangles||a.lines||a.points)[i]),
    unchanged:before===slider.value,time:b.time,size:data.length,lines:!!b.lines,moved:data.some((x,i)=>i%8>=3&&i%8<=5&&x!==0)}
  },tab)
  await page.locator('[data-page=project]').click()
  await click('pjnew')
  assert.deepEqual(errors,[])
  for(const key of ['thermal','impact']){
   await openModel(page,key,'project')
   await click('pjrun')
   await page.locator('#pjcancel').waitFor({state:'hidden',timeout:45000})
   const s=await capture()
   assert(s.frames>1&&s.valid&&s.changed&&s.unchanged&&s.bounds&&s.time,JSON.stringify(s))
   assert.equal(s.moved,key==='impact')
   if(key==='thermal'){
    assert.equal(s.factor,0)
    await select('pjUnits','si')
    const si=await capture()
    assert.equal(si.unit,'K')
    assert(Math.abs(si.hi-s.hi-273.15)<1e-6)
   }
  }
  await page.locator('#pages [data-page=elements]').click()
  const solved=()=>page.waitForFunction(()=>/^Solved/.test(document.querySelector('#elstatus').textContent))
  await solved()
  const lug=await capture('elements')
  assert(lug.valid&&lug.closed&&lug.moved&&lug.size%24===0)
  await page.locator('#elPeelPanel input[type=checkbox]').evaluate(e=>{e.checked=true;e.dispatchEvent(new Event('input'))})
  const cut=await capture('elements')
  assert(cut.closed&&cut.size!==lug.size&&cut.hi===lug.hi)
  for(const key of ['Beam2','Truss3']){
   await openModel(page,key,'elements')
   await solved()
   const s=await capture('elements')
   assert(s.valid&&s.lines&&!s.closed&&s.moved)
   assert.equal(s.size%(key==='Beam2'?16:192),0)
  }
  await openModel(page,'Impact','elements')
  await solved()
  await page.locator('#elhistory input').evaluate(e=>{e.value=1;e.dispatchEvent(new Event('input'))})
  const history=await capture('elements')
  assert(history.frames>2&&history.frame===1&&history.valid&&history.changed&&history.unchanged,JSON.stringify(history))
  for(const [key,count] of Object.entries({heat:181,coupon:61,points:181,cycle:404})){
   await page.locator('#pages [data-page='+key+']').evaluate(b=>b.click())
   const valid=await page.evaluate(({key,count})=>{
    const s=GFEMSources[key]()
    if(!s||s.frames!==count||!(s.hi>s.lo)||!s.get(s.frame).time)return false
    if(s.chart){
     return [[720,1280],[1280,720]].every(([w,h])=>{
      const c=document.createElement('canvas')
      c.width=w;c.height=h
      const g=c.getContext('2d')
      function draw(i){
       g.clearRect(0,0,w,h)
       s.chart(g,w,h,i,['#112','#378','#398','#a76','#f91','#fff'],w>h)
       return c.toDataURL()
      }
      return draw(0)!==draw(s.frame)
     })
    }
    const a=s.get(0).triangles,b=s.get(s.frame).triangles
    return s.closed&&a.length===(key==='heat'?104:18)*48&&b.every(Number.isFinite)&&
      b.some((v,i)=>v!==a[i]&&(key==='heat'?i%8===6:i%8===3))
   },{key,count})
   assert(valid,key)
  }
  assert.deepEqual(errors,[])
  console.log('Media finite element captures passed')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})


