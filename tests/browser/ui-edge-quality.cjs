'use strict'
// Compare preview alpha against pixel area, including the expected changes
// from camera motion. A frozen image would still incur a change error.
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')

async function run(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage()
  await page.goto(pathToFileURL(process.argv[2]||join(__dirname,'../../dist/GFEM.html')).href+'#rotor')
  const report=await page.evaluate(()=>{
   const size=256,half=size/2,slices=64,steps=16
   const bounds={center:[0,0,0],norm:1,extent:[1,1,1]}
   const source={closed:false,hi:1,lo:0},palette=Array(6).fill('#4080ff')
   const camera={yaw:0,pitch:90,roll:0,shape:1,zoom:1,load:1,cut:0,x:0,reveal:1,index:0}
   const settings={aa:true,debug:0,light:0,sun:17,stage:3,blend:0,finish:2,rough:45,haze:0,
    tile:1,ev:0,azimuth:0,tilt:0,expression:'base'}
   const canvas=document.createElement('canvas'),engine=GFEMStage.render(canvas)
   const gl=canvas.getContext('webgl2')
   const info=gl.getExtension('WEBGL_debug_renderer_info')
   const renderer=gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
   const rows=[],offsets=[-32.4,-16.2,0,16.2,32.4]
   for(const slope of [0,.147,.39,-.72])for(const width of [.75,1.5,2.5]){
    // At pitch 90 the world point (-y,x,0) maps to screen (x,y).
    const vertices=[]
    for(const offset of offsets){
     const point=(x,d)=>[-(offset+slope*x+d)/half,x/half,0,0,0,0,.55,0]
     const a=point(-100,0),b=point(100,0),c=point(100,width),d=point(-100,width)
     vertices.push(...a,...b,...c,...a,...c,...d)
    }
    const mesh={triangles:new Float32Array(vertices)}
    // Fixed disjoint bands include both edges and surrounding empty pixels.
    // Ignore the ends of the strips, whose coverage also depends on x clipping.
    const pixels=[]
    for(const offset of offsets)for(let x=-88;x<88;x++){
     const base=offset+slope*x
     for(let y=Math.floor(base)-4;y<=Math.floor(base)+8;y++)
      pixels.push({index:4*((y+half)*size+x+half)+3,bottom:base-y})
    }

    const modes=[false,true].map(temporal=>({temporal,frame:new Uint8Array(size*size*4),
     previous:new Float64Array(pixels.length),area:0,change:0}))
    // Run spatial first as a separate sequence to preserve temporal history.
    for(const mode of modes)for(let step=0;step<=steps;step++){
     const pan=Math.min(step,steps-step)*.25
     engine.frame(size,size,mesh,source,bounds,{...camera,y:pan/half,t:step/60},
      {...settings,temporal:mode.temporal},palette,1,null,true)
     gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,mode.frame)
     if(gl.getError()||gl.isContextLost())throw Error('WebGL readback failed')
     if(mode.temporal&&(!engine.history?.active||engine.history.used!==(step>0)))
      throw Error('Expected a cold frame followed by continuous temporal history')
     let covered=0
     for(let i=0;i<pixels.length;i++){
      const {index,bottom}=pixels[i]
      // Integrate vertical overlap exactly at 64 horizontal subpixel positions.
      let sum=0
      for(let j=0;j<slices;j++){
       const low=bottom+pan+slope*(j+.5)/slices
       sum+=Math.max(0,Math.min(1,low+width)-Math.max(0,low))
      }
      const alpha=mode.frame[index]/255
      covered+=alpha
      const error=alpha-sum/slices
      if(step){
       mode.area+=Math.abs(error)
       mode.change+=Math.abs(error-mode.previous[i])
      }
      mode.previous[i]=error
     }
     if(!covered||covered===pixels.length)throw Error('No strip contrast in readback')
    }
    const count=steps*pixels.length
    const [spatial,temporal]=modes.map(m=>({area:m.area/count,change:m.change/count}))
    rows.push({slope,width,spatial,temporal})
   }
   engine.clear()
   return {renderer,slices,steps,rows}
  })
  const summary={}
  for(const metric of ['area','change']){
   const mean=mode=>report.rows.reduce((sum,r)=>sum+r[mode][metric],0)/report.rows.length
   const spatial=mean('spatial'),temporal=mean('temporal')
   assert(spatial>0&&Number.isFinite(temporal),'Invalid coverage statistics')
   const improved=report.rows.filter(r=>r.temporal[metric]<r.spatial[metric]).length
   const regressed=report.rows.filter(r=>r.temporal[metric]>r.spatial[metric]).length
   summary[metric]={spatial,temporal,deltaPercent:100*(temporal/spatial-1),improved,regressed,
    unchanged:report.rows.length-improved-regressed}
  }
  assert(summary.area.unchanged<report.rows.length,'History had no measurable effect')
  console.log(JSON.stringify({browser:browser.version(),...report,summary}))
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
