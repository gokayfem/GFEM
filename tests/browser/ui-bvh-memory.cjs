'use strict'
// node tests/browser/ui-bvh-memory.cjs [GFEM.html]   (Edge by default)
// Retained geometry buffers only. CPU timings exclude the UI and GPU.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')

function benchmark(){
 // Fixed 128² orthographic grid, direction (.001,.001,-1).
 // Two-sided Möller–Trumbore without per-triangle allocations.
 function hit(m,i,x,y){
  const ax=m[i],ay=m[i+1],az=m[i+2]
  const ux=m[i+8]-ax,uy=m[i+9]-ay,uz=m[i+10]-az
  const vx=m[i+16]-ax,vy=m[i+17]-ay,vz=m[i+18]-az
  const px=.001*vz+vy,py=-vx-.001*vz,pz=.001*(vy-vx)
  const det=ux*px+uy*py+uz*pz
  if(!det)return Infinity
  const sx=x-ax,sy=y-ay,sz=3-az
  const u=(sx*px+sy*py+sz*pz)/det
  if(u<0||u>1)return Infinity
  const qx=sy*uz-sz*uy,qy=sz*ux-sx*uz,qz=sx*uy-sy*ux
  const v=(.001*(qx+qy)-qz)/det
  if(v<0||u+v>1)return Infinity
  const d=(vx*qx+vy*qy+vz*qz)/det
  return d>0?d:Infinity
 }
 function sweep({tree,mesh,count},depths){
  let visits=0,tests=0,hits=0
  for(let j=0;j<depths.length;j++){
   const x=((j&127)+.5)/64-1,y=((j>>7)+.5)/64-1
   let best=Infinity
   for(let i=0;i<count;){
    visits++
    const t=8*i
    const near=Math.max(0,(tree[t]-x)/.001,(tree[t+1]-y)/.001,3-tree[t+6])
    const far=Math.min(best,(tree[t+4]-x)/.001,(tree[t+5]-y)/.001,3-tree[t+2])
    if(near>far){i=tree[t+3];continue}
    const code=tree[t+7]
    if(code>=0)for(let f=0;f<=(code&3);f++){
     tests++
     best=Math.min(best,hit(mesh,24*((code>>2)+f),x,y))
    }
    i++
   }
   depths[j]=best
   if(best<Infinity)hits++
  }
  return {visits,tests,hits}
 }
 const runs=[1,4].map(cap=>({cap,build:[],walk:[],depths:new Float64Array(128*128)}))
 // Warm both paths twice, then alternate order for seven measured passes.
 for(let pass=-2;pass<7;pass++){
  for(const r of runs){
   const start=performance.now()
   const scene=gfemMediaBVH(...window.benchArgs,r.cap)
   const built=performance.now()
   const stats=sweep(scene,r.depths)
   const end=performance.now()
   if(pass>=0){
    r.build.push(built-start)
    r.walk.push(end-built)
    const treeBytes=scene.tree.buffer.byteLength,meshBytes=scene.mesh.buffer.byteLength
    r.row={cap:r.cap,nodes:scene.count,treeBytes,meshBytes,totalBytes:treeBytes+meshBytes,...stats}
   }
  }
  if(!runs[0].depths.every((d,i)=>d===runs[1].depths[i]))throw Error('Nearest ray depths differ')
  runs.reverse()
 }
 const median=a=>+a.sort((a,b)=>a-b)[3].toFixed(2)
 return runs.reverse().map(r=>({...r.row,buildMs:median(r.build),walkMs:median(r.walk)}))
}

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1220,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  const file=resolve(process.argv[2]||resolve(__dirname,'../../dist/GFEM.html'))
  await page.goto(pathToFileURL(file).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  await page.click('#mediaOpen')
  await page.click('#mediaStudio [data-tab=Photo]')
  // Capture the real preview's geometry inputs, skipping the GPU render.
  await page.evaluate(()=>{
   const build=window.gfemMediaBVH
   window.gfemMediaBVH=(...args)=>{
    window.benchArgs=args.slice(0,4)
    return build(...args)
   }
   window.gfemTraceFrame=async()=>{window.gfemMediaBVH=build}
  })
  await page.click('#msTraceRender')
  await page.locator('#msStatus').filter({hasText:'Traced'}).waitFor()
  const rows=await page.evaluate(benchmark)
  assert.deepEqual(errors,[])
  assert.ok(rows[0].hits>0&&rows[0].hits<128*128)
  assert.equal(rows[0].meshBytes,rows[1].meshBytes)
  assert.ok(rows[1].treeBytes<rows[0].treeBytes)
  console.log(channel,browser.version(),'rotor · 16384 rays · median of 7 CPU runs')
  console.table(rows)
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
