'use strict'
// Run with node tests/browser/ui-field-basis.cjs. No application bundle or solver needed.
// Compare actual WebGL pixels to the polynomial reference elements. Use
// corner-only raster triangles, so midside/center values must reach fragments.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const path=require('node:path')
const read=file=>require('node:fs').readFileSync(path.join(__dirname,'../..',file),'utf8')

function verify(shaders){
 const canvas=document.createElement('canvas'),size=128,w=canvas.width=2*size,h=canvas.height=size
 const gl=canvas.getContext('webgl2',{antialias:false})
 if(!gl)throw Error('WebGL2 required')
 gl.disable(gl.DITHER)
 const renderer=fieldRenderer(gl,shaders)
 const style={light:{checked:false},contours:{checked:false}}
 const camera={a:[1,0,0],b:[0,1,0],c:[0,0,1],s:1,span:w,ox:0,oy:h,w,h}
 const palette=Array.from({length:14},(_,i)=>[Math.min(i/8,1),i%2,((3*i)%7)/6])
 palette[10]=[1,0,0];palette[11]=[0,1,0]
 const bytes=new Uint8Array(w*h*4)
 const result={}
 for(const name of ['Tri3','Quad4','Tri6','Quad8','Quad9']){
  const shape=Shapes[name],nc=shape.corners,triangle=nc===3
  const basis=(u,v)=>triangle?shape.eval(u,v,0):shape.eval(2*u-1,2*v-1,0)
  const uv=[[0,0],[1,0],triangle?[0,1]:[1,1],[0,1]].slice(0,nc)
  const tri=triangle?[[0,1,2]]:[[0,1,2],[2,3,0]]
  // The two instances straddle index 256, exercising both texture rows.
  const points=Array.from({length:254},()=>[0,0,0]),scalar=points.map(()=>0)
  const values=[7.75,6,.35,1.25,7.3,.2,4.8,1.2,7.05]
  const skins=[0,1].map(side=>{
   const inds=shape.nodes.map(([r,s],i)=>{
    const u=triangle?r:(r+1)/2,v=triangle?s:(s+1)/2
    // Non-unit data range. The second field is the first's complement.
    scalar.push(-5+3*(side?8-values[i]:values[i]))
    return points.push([size*(side+u),size*v,0])-1
   })
   return {nc,inds,side}
  })
  renderer.geometry(skins,1,()=>({uv,tri,q:uv,shape:uv.map(p=>basis(...p))}))
  let checked=0,maxError=0
  for(const mode of ['nodal','constant','tag','nodalAgain']){
   const shade=mode==='constant'?p=>p.side?7.25:0:mode==='tag'?p=>10+p.side:null
   renderer.update(points,points,[0,0,0],scalar,[-5,19],shade)
   renderer.draw(camera,style,palette,false)
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
   if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error(name+' WebGL error')
   for(const patch of skins)for(let y=2;y<h;y+=5)for(let x=2;x<size;x+=5){
    const u=(x+.5)/size,v=(y+.5)/size
    if(triangle&&u+v>=1)continue
    const offset=4*(w*y+size*patch.side+x)
    const actual=bytes.slice(offset,offset+4)
    const where=name+' '+mode+' instance '+patch.side+' pixel '+x+','+y
    if(actual[3]!==255)throw Error(where+' missing coverage')
    checked++
    if(mode==='tag'){
     // Category colors use studio lighting even when quantitative lighting
     // is off. Verify class separation independently of highlight intensity.
     if(actual[patch.side]<180||actual[1-patch.side]>50||actual[2]>50)
      throw Error(where+' wrong category '+actual)
     continue
    }
    const raw=basis(u,v).reduce((sum,[N],i)=>sum+N*scalar[patch.inds[i]],0)
    const value=shade?shade(patch):Math.max(0,Math.min(8,(raw+5)/3))
    const k=Math.floor(value),t=value-k
    for(let c=0;c<3;c++){
     const expected=Math.round(255*((1-t)*palette[k][c]+t*palette[k+1][c]))
     const error=Math.abs(expected-actual[c])
     if(error>1)throw Error(where+' channel '+c+' expected '+expected+' got '+actual[c])
     maxError=Math.max(maxError,error)
    }
   }
  }
  if(!checked)throw Error('No pixels checked for '+name)
  result[name]={checked,maxError}
 }
 return result
}

async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true})
 try{
  const page=await browser.newPage()
  await page.addScriptTag({content:read('src/mesh/shapes.js')+'\n;\n'+read('web/ui/field-renderer.js')})
  const results=await page.evaluate(verify,['web/shaders/field.vert.glsl','web/shaders/field.frag.glsl'].map(read))
  console.log('WebGL2 field pixels, two instances, nodal / constant / tag / nodal',JSON.stringify(results))
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
