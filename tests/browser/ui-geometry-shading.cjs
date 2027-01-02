'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')

async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage()
  await page.goto(pathToFileURL(join(__dirname,'../../dist/GFEM.html')).href)
  await page.click('#pages [data-page=geometry]')
  const results=await page.evaluate(()=>{
   const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
   const result={}
   for(const [name,recipe] of Object.entries(GFEMGeometryExamples)){
    const mesh=GFEMGeometry.build(recipe)
    if(mesh.lines)continue
    const view=prepareGeometryView(mesh),skin=new Float32Array(view.count*8)
    mesh.triangles.forEach((t,i)=>t.forEach((u,k)=>skin.set(mesh.vertices[u],8*(3*i+k))))
    const media=GFEMStage.normals(skin,false,GFEMStage.givenNormals(mesh))
    const normal=q=>view.data.subarray(11*q+3,11*q+6)
    const edges=new Map()
    let seams=0,flipped=0,mismatch=0,rounded=0
    for(const [face,t] of mesh.triangles.entries())for(let i=0;i<3;i++){
     const j=(i+1)%3,q=3*face+i,n=normal(q),m=normal(3*face+j)
     if(dot(n,media.subarray(6*q,6*q+3))<.99999)mismatch++
     if(dot(n,view.normals[face])<0)flipped++
     const pair=edges.get(t[j]+','+t[i])
     if(!pair){edges.set(t[i]+','+t[j],[view.normals[face],n,m]);continue}
     const [other,a,b]=pair,angle=dot(other,view.normals[face])
     const shared=Math.min(dot(a,m),dot(b,n))>.99999
     if(angle>.82&&!shared)seams++
     if(angle<.70712&&shared)rounded++
    }
    result[name]={seams,flipped,mismatch,rounded}
   }
   return result
  })
  for(const name of ['loft','revolve','sweep','ellipsoid'])assert.ok(results[name])
  for(const [name,counts] of Object.entries(results))
   assert.deepEqual(counts,{seams:0,flipped:0,mismatch:0,rounded:0},name)
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
