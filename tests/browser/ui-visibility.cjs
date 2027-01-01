'use strict'
// Run against the bundled stage with and without camera visibility.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')

async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage()
  await page.goto(pathToFileURL(resolve(process.argv[2]||resolve(__dirname,'../../dist/GFEM.html'))).href)
  const result=await page.evaluate(()=>{
   const check=(ok,msg)=>{if(!ok)throw Error(msg)}
   // Closed columns in spatial order, with a partial final cluster. Each
   // column moves rigidly, but adjacent columns have different offsets.
   const faces=[[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]]
   const triangles=new Float32Array(41*35*12*24)
   let i=0
   for(let x=-20;x<=20;x++)for(let y=-17;y<=17;y++){
    const h=1.5+Math.sin(x*.43+y*.25)
    for(const face of faces)for(const j of [0,1,2,0,2,3]){
     const k=face[j]
     triangles.set([x+((k&1) ? .4 : -.4),y+((k&2) ? .4 : -.4),k&4?h:-1,
      3+.08*x,.06*y,0,(x+20)/40,0],i)
     i+=8
    }
   }
   const vertices=i/8,data={triangles},src={closed:true,factor:1,lo:0,hi:1}
   const bounds=GFEMStage.box(data),palette=GFEMShot.palettes.Lagoon
   const pose={yaw:-90,pitch:61,roll:4,x:0,y:0,zoom:.7,shape:1.6,load:1,reveal:1,t:0,cutting:false,cut:0}
   const style={light:12,sun:25,stage:0,finish:0,rough:32,haze:14,tile:1,ev:0,azimuth:0,
    tilt:90,expression:'base',influence:true,blend:70,caps:true,debug:0,outdoor:true,shadows:true,floor:true,aa:true,smooth:true}
   const w=384,h=240
   function stage(cull){
    const canvas=document.createElement('canvas'),engine=GFEMStage.render(canvas),gl=canvas.getContext('webgl2')
    const draw=gl.drawArrays.bind(gl)
    let counts
    gl.drawArrays=(mode,first,n)=>{
     if(mode===gl.TRIANGLES&&n>3){
      const pass=gl.isEnabled(gl.STENCIL_TEST)?'stencil':gl.getParameter(gl.VIEWPORT)[2]===w?'color':'shadow'
      counts[pass]+=n
      if(pass==='color')counts.draws++
     }
     draw(mode,first,n)
    }
    return (sample,source)=>{
     counts={color:0,draws:0,shadow:0,stencil:0}
     engine.frame(w,h,sample,source,bounds,pose,{...style,cull},palette,1)
     const pixels=new Uint8Array(w*h*4)
     gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
     check(!gl.getError()&&!gl.isContextLost(),'WebGL failure')
     return {pixels,...counts}
    }
   }
   // Hardware rasterizers may round a few channels differently between draw layouts.
   const close=(a,b)=>{
    let off=0
    if(a.length!==b.length)return false
    for(let i=0;i<a.length;i++){
     const d=Math.abs(a[i]-b[i])
     if(d>4||d&&++off>a.length/4000)return false
    }
    return true
   }
   const reference=stage(false),trial=stage(true),cases={}
   function compare(name,kind,sample=data,source=src){
    const a=reference(sample,source),b=trial(sample,source)
    check(close(a.pixels,b.pixels),name+' mismatch at byte '+a.pixels.findIndex((v,i)=>v!==b.pixels[i]))
    check(a.color===vertices&&a.draws===1,name+' baseline draw')
    check(a.shadow===b.shadow&&a.stencil===b.stencil,name+' auxiliary pass changed')
    check(b.stencil===(pose.cutting?vertices:0),name+' incomplete cap stencil')
    if(kind==='full')check(b.color===vertices&&b.draws===1,name+' full draw')
    else if(kind==='empty')check(b.draws===0,name+' offscreen draw')
    else check(b.color>0&&b.color<vertices,name+' expected partial draw')
    cases[name]={color:b.color,draws:b.draws,shadow:b.shadow,stencil:b.stencil}
    return b.pixels
   }
   compare('full','full')
   pose.zoom=4.3
   pose.x=.7
   const forward=compare('partial')
   pose.load=-1.25
   const reverse=compare('reverse')
   check(cases.reverse.shadow===vertices,'Missing offscreen shadow casters')
   check(forward.some((v,i)=>v!==reverse[i]),'Unchanged reversed load')
   pose.cutting=true
   compare('caps')
   pose.x=20
   compare('offscreen','empty')
   pose.zoom=.7
   pose.x=0
   style.tilt=0
   compare('section')
   pose.zoom=4.3
   pose.cutting=false
   pose.x=-.85
   const geometry=triangles.slice(),field=new Float32Array(vertices)
   for(let k=0;k<vertices;k++){
    geometry.fill(0,k*8+3,k*8+7)
    field[k]=triangles[k*8+6]
   }
   const fixed={...src,factor:0,fixedSkin:true}
   const scalar=field=>({scalarSkin:{geometry,field},get triangles(){throw Error('Expanded scalar skin')}})
   pose.load=1
   const first=compare('scalar',null,scalar(field),fixed)
   const last=compare('updated',null,scalar(field.map(v=>1-v)),fixed)
   check(first.some((v,i)=>v!==last[i]),'Scalar change invisible')
   return {triangles:vertices/3,baselineVertices:vertices,cases}
  })
  console.log(result)
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
