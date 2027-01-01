// Poly Haven, Empty Workshop by Sergej Majboroda (CC0). See MEDIA-ENV.md.
// Keep the embedded RGBE bytes unchanged. Decode only when creating a GPU map.
globalThis.uploadGFEMEnv=function(gl){
 const bytes=typeof gfemEnvBytes!=='string'?gfemEnvBytes:Uint8Array.fromBase64?Uint8Array.fromBase64(gfemEnvBytes):
  Uint8Array.from(atob(gfemEnvBytes),ch=>ch.charCodeAt(0))
 const bad=()=>{throw Error('Invalid workshop environment map.')}
 const header='#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 512 +X 1024\n'
 let pos=0,w=1024,h=512
 for(let i=0;i<header.length;i++)if(bytes[pos++]!==header.charCodeAt(i))bad()
 const row=new Uint8Array(w*4),pixels=new Float32Array(w*h*4)
 for(let y=h-1;y>=0;y--){
  if(bytes[pos++]!==2||bytes[pos++]!==2||bytes[pos++]!==4||bytes[pos++]!==0)bad()
  for(let c=0;c<4;c++){
   let i=c*w
   const end=i+w
   while(i<end){
    const code=bytes[pos++],count=code>128?code-128:code
    if(!count||i+count>end)bad()
    if(code>128)row.fill(bytes[pos++],i,i+count)
    else{row.set(bytes.subarray(pos,pos+count),i);pos+=count}
    i+=count
   }
  }
  for(let i=0;i<w;i++){
   const e=row[3*w+i],k=4*(w*y+i)
   const scale=e?2**(e-136):0
   pixels[k]=row[i]*scale
   pixels[k+1]=row[w+i]*scale
   pixels[k+2]=row[2*w+i]*scale
   pixels[k+3]=1
  }
 }
 if(pos!==bytes.length)bad()
 const texture=gl.createTexture(),target=gl.TEXTURE_2D
 gl.bindTexture(target,texture)
 gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.REPEAT)
 gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
 gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 // Build levels in place in linear radiance. WebGL2 can filter RGBA16F,
 // but automatic float mip generation can require a rendering extension.
 for(let level=0;;level++){
  gl.texImage2D(target,level,gl.RGBA16F,w,h,0,gl.RGBA,gl.FLOAT,pixels.subarray(0,4*w*h))
  if(w===1)break
  const nextH=Math.max(1,h/2),stride=h===1?0:4*w
  let to=0
  for(let y=0;y<nextH;y++)for(let x=0;x<w;x+=2){
   const from=4*(2*y*w+x)
   for(let j=from;j<from+4;j++)
    pixels[to++]=.25*(pixels[j]+pixels[j+4]+pixels[j+stride]+pixels[j+stride+4])
  }
  w/=2;h=nextH
 }
 return texture
}
