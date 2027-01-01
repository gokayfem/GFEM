// Preview-only orthographic reprojection. Discrete samples are independent.
globalThis.GFEMTemporal=function(gl,program,screen,edges,fragment,bind){
 let shader,slots=[],previous,failed=false
 const status={used:false,active:false,unavailable:false}
 function reset(){previous=null;status.used=status.active=false}
 function clear(){
  for(const t of slots){
   gl.deleteTexture(t.color);gl.deleteTexture(t.depth);gl.deleteFramebuffer(t.fbo)
  }
  slots=[];reset()
 }
 function allocate(w,h){
  clear()
  for(let i=0;i<2;i++){
   const fbo=gl.createFramebuffer(),slot={w,h,fbo}
   slots.push(slot)
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
   for(const [key,location] of [['color',0],['depth',1]]){
    const tex=slot[key]=gl.createTexture()
    bind(7,tex)
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+location,gl.TEXTURE_2D,tex,0)
   }
   gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1])
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
    throw Error('Temporal frame storage unavailable.')
  }
 }
 function paint(w,h,data,source,bounds,p,s,ambient,cam,scale,scene,depth,palette){
  if(failed||w*h>1600000||!s.temporal||s.debug!==0||s.expression!=='base'||
     s.pulse||s.reveal||s.rampLoad||p.cutting||data.points||data.lines)return false
  try{
   if(!shader)shader=program(screen,edges.replace('out vec4 pixel;','layout(location=0) out vec4 pixel;')
      .replace('void main()','void spatial()')+'\n'+fragment)
   if(slots[0]?.w!==w||slots[0]?.h!==h)allocate(w,h)
  }catch(error){
   clear();failed=status.unavailable=true
   console.warn('Using spatial antialiasing.',error)
   return false
  }
  const signature=JSON.stringify([Object.entries(s).filter(([key])=>key!=='a'&&key!=='b'),
   source.lo,source.hi,bounds.center,bounds.norm,p.index,p.shape,p.load,p.reveal,palette])
  const curr={signature,data,source,ambient,t:p.t,cam,frame:[scale*h/w,scale,p.x,p.y]}
  const old=previous||curr
  const matrix=cam.flatMap(b=>old.cam.map(a=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]))
  const same=previous&&old.data===data&&old.source===source&&old.ambient===ambient&&
    old.signature===signature&&Math.abs(old.t-p.t)<=.12&&
    matrix[0]+matrix[4]+matrix[8]>2.96&&Math.abs(old.frame[1]/scale-1)<.12&&
    Math.abs(p.x-old.frame[2])<.18&&Math.abs(p.y-old.frame[3])<.18
  const [target,prior]=slots
  gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo)
  shader()
  for(const [name,unit,texture] of [['scene',6,scene],['nowDepth',1,depth],
     ['priorColor',7,prior.color],['priorDepth',8,prior.depth]]){
   bind(unit,texture);gl.uniform1i(shader(name),unit)
  }
  gl.uniform2f(shader('stepUV'),1/w,1/h)
  gl.uniform1i(shader('validHistory'),same?1:0)
  gl.uniform4fv(shader('currentFrame'),curr.frame)
  gl.uniform4fv(shader('priorFrame'),old.frame)
  gl.uniformMatrix3fv(shader('toPrior'),false,matrix)
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null)
  gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST)
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  slots.reverse();previous=curr;status.active=true;status.used=!!same
  return true
 }
 return {paint,reset,clear,status}
}
