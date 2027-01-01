'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {join}=require('node:path')
const {createHash}=require('node:crypto')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const web=name=>fs.readFileSync(join(__dirname,'../../web',name))
const data=web('assets/hall.hdr')
assert.equal(data.length,1719455)
assert.equal(createHash('md5').update(data).digest('hex'),'288059ac470230c86ec3cb00d96de4bf')
assert.equal(createHash('sha256').update(data).digest('hex'),'16e32fda97c5b77b5e591d7cb1f8093e4336542385d7b04a69f772d2cd6c64cc')
async function main(){
 const channel=process.env.BROWSER_CHANNEL||'msedge'
 const browser=await chromium.launch({channel:channel==='edge'?'msedge':channel,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage()
  await page.addScriptTag({content:'const gfemEnvBytes="'+data.toString('base64')+'";\n'+web('media/media-env.js')})
  const result=await page.evaluate(source=>{
   const c=document.createElement('canvas')
   c.width=1024;c.height=512
   const gl=c.getContext('webgl2')
   const start=performance.now()
   const texture=uploadGFEMEnv(gl)
   const elapsed=performance.now()-start
   if(!gl.isTexture(texture)||gl.getError())throw Error('HDR texture upload failed')
   for(const [key,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
    [gl.TEXTURE_WRAP_S,gl.REPEAT],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])
    if(gl.getTexParameter(gl.TEXTURE_2D,key)!==value)throw Error('Unexpected HDR texture sampler state')
   const program=gl.createProgram()
   for(const [kind,text] of [[gl.VERTEX_SHADER,`#version 300 es
    void main(){gl_Position=vec4(float((gl_VertexID<<1)&2)*2.-1.,float(gl_VertexID&2)*2.-1.,0.,1.);}`],
    [gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    uniform int pass;
    out vec4 color;
    `+source+`
    void main(){
     vec2 uv=gl_FragCoord.xy/vec2(1024,512);
     vec3 d=normalize(vec3((uv.x-.5)*1.5,(uv.y-.5)*.75,-1.));
     vec3 c=pass==0?textureLod(hall,uv,0.).rgb:hallLight(d,pass==2?.62:0.);
     if(pass==3)c=textureLod(hall,uv,10.).rgb;
     color=vec4(pass==3?c:pow(c/(1.+c),vec3(.45455)),1.);
    }`]]){
    const shader=gl.createShader(kind)
    gl.shaderSource(shader,text);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
   }
   gl.linkProgram(program)
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
   gl.useProgram(program)
   const images=[],gradients=[],sample=new Uint8Array(c.width*c.height*4)
   for(let pass=0;pass<=3;pass++){
    gl.uniform1i(gl.getUniformLocation(program,'pass'),pass)
    gl.drawArrays(gl.TRIANGLES,0,3)
    gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,sample)
    if(gl.getError())throw Error('WebGL error at pass '+pass)
    let diff=0
    for(let i=4;i<sample.length;i+=4)diff+=Math.abs(sample[i]-sample[i-4])
    gradients.push(diff/(c.width*c.height))
    if(pass!==3)images.push(c.toDataURL())
   }
   return {images,gradients,rgb:Array.from(sample.slice(0,3)),elapsed}
  },web('shaders/media-env.glsl').toString())
  const {rgb,gradients,elapsed}=result
  console.log({rgb,gradients,elapsed})
  assert(gradients[1]>.5&&gradients[2]<gradients[1]*.25)
  assert(rgb.every((v,i)=>Math.abs(v-[191,178,162][i])<=1))
  if(process.argv[2])result.images.forEach((url,i)=>fs.writeFileSync(join(process.argv[2],'workshop-'+i+'.png'),Buffer.from(url.split(',')[1],'base64')))
 }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
