'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const Shapes=require('../../src/mesh/shapes')

// Re-encode the lug as Gmsh 4.1 with one extra point group.
function lugMSH(){
 const m=require('../../examples/lug.json')
 const groups=Object.entries(m.groups)
 const box='0 0 0 1 1 1',n=m.nodes.length
 const names=['0 1 "LoadPoint"',...groups.map(([g],i)=>'2 '+(i+1)+' "'+g+'"'),'3 1 "Steel"']
 const blocks=[[0,1,15,[[0]]],...groups.map(([,f],i)=>[2,i+1,Shapes.Tri6.gmsh,f]),[3,1,Shapes.Tet10.gmsh,m.elements.map(e=>e.nodes)]]
 let id=0
 const body=blocks.flatMap(([d,e,t,c])=>[[d,e,t,c.length].join(' '),...c.map(q=>[++id,...q.map(i=>i+1)].join(' '))])
 const s=(k,l)=>['$'+k,...l,'$End'+k].join('\n')+'\n'
 return s('MeshFormat',['4.1 0 8'])+s('PhysicalNames',[names.length,...names])+
  s('Entities',['1 0 '+groups.length+' 1','1 0 0 0 1 1',...groups.map((_,i)=>(i+1)+' '+box+' 1 '+(i+1)+' 0'),'1 '+box+' 1 1 0'])+
  s('Nodes',['1 '+n+' 1 '+n,'3 1 0 '+n,...m.nodes.map((_,i)=>i+1),...m.nodes.map(p=>p.join(' '))])+
  s('Elements',[blocks.length+' '+id+' 1 '+id,...body])
}
const obj='v 0 0 0\nv 20 0 0\nv 0 20 0\nv 0 0 20\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4\nl 1 2\n'
const file=(name,text)=>({name,mimeType:'text/plain',buffer:Buffer.from(text)})

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>errors.push(e.stack))
  page.on('dialog',d=>d.accept())
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href)
  const tab=name=>page.locator('#pages [data-page='+name+']').click()
  const shows=(id,text)=>page.waitForFunction(([id,text])=>document.getElementById(id).textContent.includes(text),[id,text])
  const msh=file('lug.msh',lugMSH())

  assert.deepEqual(await page.evaluate(()=>[typeof GFEMRemesh.planGeometryEdit,typeof GFEMSurfaceRemesh.build]),['function','function'])

  await tab('elements')
  await page.locator('#elfile').setInputFiles(msh)
  await shows('elstatus','LoadPoint')
  await shows('elnote','LoadPoint')

  await tab('project')
  await page.locator('#pjfile').setInputFiles(join(__dirname,'../../examples/lug.json'))
  await shows('pjtasks','Lifting lug')
  await page.locator('#pjreplace').click()
  await page.locator('#pjmeshFile').setInputFiles(msh)
  await page.locator('#pjconfirm').click()
  await shows('pjDialogBody','LoadPoint')
  await page.locator('#pjconfirm').click()
  await shows('pjstatus','LoadPoint')

  await tab('remesh')
  await shows('rmstatus','Remeshed in')
  await page.locator('#rmfile').setInputFiles(file('tet.obj',obj))
  await shows('rmstatus','Skipped unsupported OBJ records')

  await tab('geometry')
  await page.locator('#geoCanvas').waitFor()
  await page.locator('#geoFile').setInputFiles(file('tet.obj',obj))
  await shows('geoStatus','Skipped unsupported OBJ records')
  const scene={kind:'scene',objects:[{recipe:{kind:'extrude',profile:[[0,0],[10,0],[10,10],[0,10]],height:10},modifiers:[{type:'bevel',width:50}]}]}
  await page.locator('#geoFile').setInputFiles(file('bevel.json',JSON.stringify(scene)))
  await shows('geoStatus','Bevel width reduced from 50 mm to 4.75 mm')

  await tab('printing')
  await page.locator('#prFile').setInputFiles(file('tet.obj',obj))
  await shows('prIssues','Skipped unsupported OBJ records')
  assert.deepEqual(errors,[])
  console.log('Import and geometry warnings are visible')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
