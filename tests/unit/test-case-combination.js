'use strict'
const assert=require('node:assert/strict')
const P=require('../../src/project/project'),C=require('../../src/project/case-combination'),lib=require('../../src/mechanics/elements')
const example=require('../../src/models/element-examples')
const near=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol*Math.max(1,Math.abs(b)),a+' vs '+b)
const p=P.empty(),m=example('Hex8')
m.props.rho=2.7e-9
m.gravity=[0,-9810,0]
m.loads.push({kind:'pressure',group:'Tip',value:3,linear:[1,0,.01,0]})
m.loads.push({kind:'nodal',nodes:[19],vector:[100,0,10]})
const id=P.addModel(p,m),a=P.capture(p,id,'Primary')
const b=P.capture(p,id,'Secondary'),B=P.lookup(p.cases,b)
B.loads=[{kind:'force',group:'Tip',vector:[10,20,30]},
 {kind:'remote',group:'Tip',point:[135,25,5],vector:[0,0,-80],moment:[50,60,70]}]
B.gravity=[0,-9810,100]
const source=structuredClone(p)
const terms=[{id:a,factor:1.5},{id:b,factor:-.25}]
const c=C.add(p,id,'Design',terms),combined=P.resolve(p,id).model
assert.equal(P.lookup(p.studies,id).loadcase,c)
assert.deepEqual(p.cases.slice(0,2),source.cases)
assert.equal(p.cases[2].name,'Design [1.5×#'+a+', -0.25×#'+b+']')
assert.deepEqual(combined.supports,m.supports)
assert.deepEqual(combined.gravity,[0,-12262.5,-25])
assert.deepEqual(combined.loads[0].linear,m.loads[0].linear)
assert.deepEqual(combined.loads[1].linear,m.loads[1].linear)
assert.equal(combined.loads[1].value,4.5)
assert.deepEqual(combined.loads[2].vector,[150,0,15])
assert.deepEqual(combined.loads[3].vector,[-2.5,-5,-7.5])
assert.deepEqual(combined.loads[4].point,B.loads[1].point)
assert.deepEqual(combined.loads[4].moment,[-12.5,-15,-17.5])
const selected=k=>{
 const q=structuredClone(p)
 P.lookup(q.studies,id).loadcase=k
 return P.resolve(q,id).model
}
const cases=[a,b,c].map(selected)
for(const [solve,keys] of [[lib.solve,['f','R','U']],[lib.inspect,['forceN','momentNmm']]]){
 const [x,y,z]=cases.map(m=>solve(m))
 for(const k of keys){
  const left=x[k].flat(),right=y[k].flat()
  z[k].flat().forEach((v,i)=>near(v,1.5*left[i]-.25*right[i]))
 }
}
assert.deepEqual(P.parse(JSON.stringify(p)),p)
B.loads[1].moment[0]=999
assert.equal(combined.loads[4].moment[0],-12.5)
function reject(doc,terms,regex){
 const before=structuredClone(doc)
 assert.throws(()=>C.add(doc,id,'Invalid',terms),regex)
 assert.deepEqual(doc,before)
}
reject(p,[terms[0],terms[0]],/once/)
reject(p,[terms[0]],/two captured/)
reject(p,[terms[0],{id:b,factor:Infinity}],/finite/)
reject(p,[terms[0],{id:b,factor:1e308}],/overflow/)
const another=P.addModel(p,example('Hex8')),other=P.capture(p,another,'Other mesh')
reject(p,[terms[0],{id:other,factor:1}],/selected part/)
for(const patch of [{steps:{factors:[1]}},{transient:{}},{modal:{count:1}},{obstacles:[{}]},{props:{...m.props,plastic:{yield:30,H:0}}}]){
 const doc=structuredClone(p)
 Object.assign(doc.parts[0].model,patch)
 reject(doc,terms,/linear/i)
}
B.supports[0].values[0]=.25
reject(p,terms,/prescribed/)
P.lookup(p.cases,a).supports[0].values[0]=.25
C.add(p,id,'Single prescribed motion',terms)
const prescribed=P.resolve(p,id).model
assert.deepEqual(prescribed.supports,[{group:'Root',values:[.25,0,0]}])
near(lib.solve(prescribed).U[0][0],.25)
// Nodal moment components are scaled like translational forces.
const beam=example('Beam2')
beam.loads=[{kind:'nodal',nodes:[4],vector:[0,0,-12,17,-11,7]}]
const j=P.addModel(p,beam),e=P.capture(p,j,'Moment'),f=P.capture(p,j,'Other')
C.add(p,j,'Reverse',[{id:e,factor:-2},{id:f,factor:0}])
const loaded=P.resolve(p,j).model
assert.equal(loaded.loads.length,1)
loaded.loads[0].vector.forEach((v,i)=>near(v,-2*beam.loads[0].vector[i]))
lib.solve(loaded)
console.log('Load combinations passed mixed loads, gravity, moments, displacements, reactions, snapshot isolation, support matching, rejection and round trip.')

// Optional browser regression: node tests/unit/test-case-combination.js --browser [GFEM.html]
async function ui(){
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
 const {pathToFileURL}=require('node:url')
 const {join}=require('node:path')
 const {text}=require('node:stream/consumers')
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1520,height:960},acceptDownloads:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL(process.argv[3]||join(__dirname,'../../dist/GFEM.html')).href)
  const q=id=>page.locator('#pj'+id)
  const click=id=>q(id).click()
  await page.click('#pages [data-page=project]')
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),click('open')])
  await picker.setFiles({name:'combination.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(source))})
  await q('Combine').waitFor()
  await click('Combine')
  await q('CombinationName').fill('Design')
  const factors=q('CombinationCases').locator('input[type=number]')
  await factors.first().fill('')
  await click('confirm')
  await q('DialogError').filter({hasText:/finite scale/}).waitFor()
  await factors.first().fill('1.5')
  await factors.last().fill('-.25')
  await click('confirm')
  await q('dialog').waitFor({state:'detached'})
  assert.equal(+await q('loadcase').inputValue(),c)
  await click('run')
  await q('status').filter({hasText:/Computed/}).waitFor()
  const [file]=await Promise.all([page.waitForEvent('download'),click('export')])
  const {project,result}=JSON.parse(await text(await file.createReadStream()))
  assert.deepEqual(P.resolve(project,id).model,combined)
  const solved=lib.solve(combined)
  result.U.flat().forEach((x,i)=>near(x,solved.U.flat()[i]))
  await click('undo')
  assert.equal(+await q('loadcase').inputValue(),b)
  assert.deepEqual(errors,[])
  console.log('Combination UI passed input validation, worker solve, snapshot export, Node agreement and undo.')
 }finally{await browser.close()}
}
if(process.argv[2]==='--browser')ui().catch(e=>{console.error(e);process.exitCode=1})
