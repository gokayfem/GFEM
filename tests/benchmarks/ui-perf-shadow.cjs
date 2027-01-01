'use strict'
// Compare the trial with a second renderer that always regenerates the
// shadow map. Optional argv[3] is the original media-render.js.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url')
const {readFileSync}=require('node:fs')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:980}})
  const reference=process.argv[3]?readFileSync(process.argv[3],'utf8'):
   readFileSync(resolve(__dirname,'../../web/media/media-render.js'),'utf8').replace('const last=shadowState','const last=null')
  await page.goto(pathToFileURL(resolve(process.argv[2]||resolve(__dirname,'../../dist/GFEM.html'))).href+'#rotor')
  await page.locator('#pjstatus').filter({hasText:'Computed'}).waitFor({timeout:45000})
  await page.addScriptTag({content:reference.replace('globalThis.GFEMStage=','globalThis.ReferenceStage=')})
  const result=await page.evaluate(()=>{
   const src=GFEMSources.project(),data=src.get(0),box=GFEMStage.box(data,src.bounds)
   const pose={yaw:-71,pitch:17,roll:3,shape:1,load:1,cut:.22,cutting:false,
     x:0,y:0,zoom:.84,reveal:1,t:0}
   const style={light:12,sun:25,stage:0,finish:0,rough:32,haze:14,tile:1,ev:0,azimuth:0,
    tilt:6,expression:'base',influence:true,blend:70,caps:true,debug:0,outdoor:true,shadows:true,floor:true,aa:true,smooth:true}
   const palette=GFEMShot.palettes.Lagoon
   const stages=[ReferenceStage,GFEMStage].map(api=>{
    const canvas=document.createElement('canvas'),engine=api.render(canvas),gl=canvas.getContext('webgl2')
    const viewport=gl.viewport.bind(gl),st={count:0,gl,engine}
    gl.viewport=(x,y,w,h)=>{if(w===1536&&h===1536)st.count++;viewport(x,y,w,h)}
    return st
   })
   const [base,test]=stages
   const draw=(ctx,w,h,d=data)=>ctx.engine.frame(w,h,d,src,box,pose,style,palette,1)
   function read({gl},w=1,h=1){
    const pixels=new Uint8Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    if(gl.getError())throw Error('GL error')
    return pixels
   }
   let cases=0
   function compare(label,shadow,d=data,h=216){
    const prior=test.count
    const [a,b]=stages.map(ctx=>{draw(ctx,384,h,d);return read(ctx,384,h)})
    if(test.count-prior!==shadow)throw Error(label+' shadow count')
    for(let i=0;i<a.length;i++)if(a[i]!==b[i])throw Error(label+' mismatch, byte '+i)
    cases++
   }
   compare('cold',1)
   for(const [k,x] of [['x',.15],['zoom',1.15],['reveal',.5]]){pose[k]=x;compare(k,0)}
   style.finish=1;compare('copper',0)
   compare('resize',0,data,240)
   for(const [k,x] of [['roll',16],['pitch',21],['yaw',-61],['shape',.8],['load',1.85],['cutting',true],['cut',.05]]){
    pose[k]=x;compare(k,1)
   }
   for(const [k,x] of [['azimuth',14],['sun',15],['light',-22],['expression','base*0.81']]){
    style[k]=x;compare(k,1)
   }
   style.shadows=false;compare('off',0)
   style.shadows=true;compare('on',1)
   compare('other geometry',1,{...data,triangles:data.triangles.slice()})
   box.center[1]+=.01;compare('recenter',1)
   pose.cutting=false;compare('restore',1)
   style.expression='base';style.finish=0
   pose.x=0;pose.zoom=.82
   function consistent(ctx,n,rotate){
    const before=ctx.count
    for(let i=0;i<n;i++){
     pose.yaw=rotate?-60+i:-60
     pose.reveal=i/(n-1)
     draw(ctx,960,540)
    }
    read(ctx)
    return ctx.count-before
   }
   const fixed=stages.map(ctx=>consistent(ctx,60,false))
   const rotation=stages.map(ctx=>{pose.yaw=-100;draw(ctx,960,540);return consistent(ctx,60,true)})
   if(String(fixed)!=='60,1'||String(rotation)!=='60,60')throw Error('Shadow sequence count')
   function bench(rotate){
    // Alternating order, one final synchronous read per batch, warm programs.
    const sample=[[],[]]
    for(let i=0;i<10;i++)for(const k of [i%2,1-i%2]){
     const t=performance.now()
     consistent(stages[k],48,rotate)
     if(i)sample[k].push((performance.now()-t)/48)
    }
    return sample.map(xs=>+xs.sort((a,b)=>a-b)[4].toFixed(3))
   }
   const gl=test.gl,adapter=gl.getExtension('WEBGL_debug_renderer_info')
   return {device:adapter?gl.getParameter(adapter.UNMASKED_RENDERER_WEBGL):'unavailable',
     triangles:data.triangles.length/24,exactImageComparisons:cases,order:['reference','trial'],
     shadowPasses:{fixed,rotation},medianMsPerDraw:{fixed:bench(false),rotation:bench(true)}}
  })
  console.log(JSON.stringify(result,null,2))
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
